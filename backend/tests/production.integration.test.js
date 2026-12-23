// Boots the REAL server.js in production mode as a separate process and checks what a host or visitor would see.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('fs'); const path = require('path'); const net = require('net');
const mongoose = require('mongoose');

const DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
const DB = 'mongodb://127.0.0.1:27017/saintpets_prod_' + Date.now();
let dbUp = false; let proc; let base; let out = '';
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const baseEnv = (port) => ({ ...process.env, NODE_ENV: 'production', PORT: String(port), JWT_SECRET: 'k'.repeat(48), MONGODB_URI: DB, PUBLIC_SITE_URL: 'https://saintpets.example', CLIENT_URL: 'https://saintpets.example', PRODUCTION_REHEARSAL: 'true', STORAGE_DRIVER: 'database', FRONTEND_DIST: DIST, STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '' });
const ready = async () => { for (let i = 0; i < 60; i++) { try { if ((await fetch(`${base}/api/health/ready`)).status === 200) return true; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const t = (name, fn) => test(name, async (c) => { if (!dbUp) return c.skip('no database'); if (!fs.existsSync(path.join(DIST, 'index.html'))) return c.skip('frontend not built (npm run build)'); await fn(c); });

test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; await mongoose.connection.dropDatabase(); await mongoose.disconnect(); } catch { return; }
  if (!fs.existsSync(path.join(DIST, 'index.html'))) return;
  const port = await freePort(); base = `http://127.0.0.1:${port}`;
  proc = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: baseEnv(port), stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => { out += d; }); proc.stderr.on('data', (d) => { out += d; });
  assert.ok(await ready(), `server did not become ready:\n${out}`);
});
test.after(async () => { if (proc && proc.exitCode === null) proc.kill('SIGKILL'); if (dbUp) { await mongoose.connect(DB); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); } });

t('server starts in production mode and reports it is serving the website', async () => {
  assert.match(out, /production, serving website/);
  assert.match(out, /\[config\] warning/); // rehearsal warnings are visible, not hidden
  const r = await (await fetch(`${base}/api/health/ready`)).json(); assert.deepEqual(r, { ok: true, database: 'up' });
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
});

t('visitors get the website for every page route, including links with dots in them (renewal tokens)', async () => {
  for (const p of ['/', '/join', '/assistance', '/privacy', '/admin/login', '/admin/members', '/registration/success?session_id=cs_test_x', '/renew/aaa.bbb.ccc', '/no-such-page']) {
    const r = await fetch(base + p); assert.equal(r.status, 200, p); assert.match(r.headers.get('content-type'), /text\/html/, p);
    assert.match(await r.text(), /<div id="root">/, p);
  }
});

t('caching: hashed assets are immutable for a year, the page itself is never stale', async () => {
  const html = await (await fetch(base + '/')).text();
  const asset = /\/assets\/[^"']+\.js/.exec(html)[0];
  const a = await fetch(base + asset); assert.equal(a.status, 200); assert.match(a.headers.get('content-type'), /javascript/);
  assert.match(a.headers.get('cache-control'), /max-age=31536000/); assert.match(a.headers.get('cache-control'), /immutable/);
  assert.match((await fetch(base + '/')).headers.get('cache-control'), /no-cache/);
  assert.match((await fetch(base + '/robots.txt')).headers.get('cache-control'), /no-cache/);
});

t('missing files are real 404s (so photo and logo fallbacks work), and API errors stay JSON', async () => {
  for (const p of ['/assets/missing.js', '/photos/dog.jpg', '/brand/logo.png']) assert.equal((await fetch(base + p)).status, 404, p);
  const r = await fetch(`${base}/api/nope`); assert.equal(r.status, 404); assert.match(r.headers.get('content-type'), /json/);
  assert.equal((await fetch(`${base}/api/admin/stats`)).status, 401);
});

t('robots.txt keeps private pages out of search engines', async () => {
  const txt = await (await fetch(base + '/robots.txt')).text();
  for (const d of ['/admin', '/renew/', '/registration/']) assert.match(txt, new RegExp(`Disallow: ${d}`));
});

t('security headers: CSP enforced by default, no sniffing, no framing, no server fingerprint', async () => {
  const r = await fetch(base + '/');
  const csp = r.headers.get('content-security-policy'); assert.ok(csp, 'CSP present and enforced');
  assert.equal(r.headers.get('content-security-policy-report-only'), null);
  for (const d of ["default-src 'self'", "script-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "img-src 'self' data: blob:"]) assert.ok(csp.includes(d), d);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('x-powered-by'), null);
  assert.match(r.headers.get('strict-transport-security') || '', /max-age/);
});

t('nothing outside the website folder is reachable (path traversal and hidden files)', async () => {
  for (const p of ['/..%2f..%2fbackend%2f.env', '/%2e%2e/%2e%2e/backend/package.json', '/assets/..%2f..%2f..%2fbackend%2fserver.js', '/.env', '/uploads/anything.png']) {
    const r = await fetch(base + p); const body = await r.text();
    assert.ok(!/JWT_SECRET|require\('/.test(body), p); assert.ok(r.status === 404 || /<div id="root">/.test(body) || r.status === 400, `${p} -> ${r.status}`);
  }
});

t('admin cookie is Secure + HttpOnly + SameSite=Lax in production', async () => {
  const mongoose2 = require('mongoose'); await mongoose2.connect(DB);
  const bcrypt = require('bcryptjs'); const Admin = require('../models/Admin');
  await Admin.create({ email: 'o@x.test', passwordHash: await bcrypt.hash('a-long-test-password', 10) }); await mongoose2.disconnect();
  const r = await fetch(`${base}/api/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'o@x.test', password: 'a-long-test-password' }) });
  assert.equal(r.status, 200); const sc = r.headers.getSetCookie()[0];
  assert.match(sc, /HttpOnly/i); assert.match(sc, /Secure/i); assert.match(sc, /SameSite=Lax/i);
});

t('plain-http requests behind a proxy are redirected to the real https address; health checks are not', async () => {
  const r = await fetch(`${base}/join?x=1`, { headers: { 'x-forwarded-proto': 'http', host: 'evil.example' }, redirect: 'manual' });
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), 'https://saintpets.example/join?x=1'); // uses OUR address, not the Host header
  assert.equal((await fetch(`${base}/api/health/ready`, { headers: { 'x-forwarded-proto': 'http' }, redirect: 'manual' })).status, 200);
  assert.equal((await fetch(`${base}/join`, { headers: { 'x-forwarded-proto': 'https' }, redirect: 'manual' })).status, 200);
});

t('stopping the server (SIGTERM, as hosts do on every deploy) shuts down cleanly with exit code 0', async () => {
  const code = await new Promise((res) => { proc.once('exit', (c) => res(c)); proc.kill('SIGTERM'); });
  assert.equal(code, 0); assert.match(out, /SIGTERM received/);
});

test('a production server with unsafe settings refuses to start and says why', async () => {
  const port = await freePort();
  const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...baseEnv(port), PRODUCTION_REHEARSAL: 'false', JWT_SECRET: 'too-short' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  const code = await new Promise((res) => p.once('exit', res));
  assert.equal(code, 1); assert.match(log, /JWT_SECRET/); assert.match(log, /PUBLIC_SITE_URL|MONGODB_URI|CLIENT_URL/);
});
