// No database needed: these exercise paths that are rejected before any DB access.
process.env.JWT_SECRET = 'x'.repeat(40);
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');

let server, base;
test.before(async () => { server = app.listen(0); base = `http://127.0.0.1:${server.address().port}/api`; });
test.after(() => server.close());

test('health check', async () => {
  const r = await fetch(`${base}/health`);
  assert.equal(r.status, 200);
});

test('admin routes reject unauthenticated requests', async () => {
  for (const p of ['/admin/auth/me', '/admin/settings', '/admin/plans', '/admin/discounts']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 401, p);
  }
  const w = await fetch(`${base}/admin/settings`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(w.status, 401);
});

test('forged JWT is rejected', async () => {
  const r = await fetch(`${base}/admin/settings`, { headers: { authorization: 'Bearer abc.def.ghi' } });
  assert.equal(r.status, 401);
});

test('no public admin signup route exists', async () => {
  for (const p of ['/admin/register', '/admin/auth/register', '/admin/signup']) {
    const r = await fetch(base + p, { method: 'POST' });
    assert.ok([401, 404].includes(r.status), `${p} -> ${r.status}`);
  }
});

test('login validates input before touching the DB', async () => {
  const r = await fetch(`${base}/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nope' }) });
  assert.equal(r.status, 422);
});

test('quote validates input', async () => {
  const r = await fetch(`${base}/public/quote`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ planKey: '3-month', petCount: 0 }) });
  assert.equal(r.status, 422);
});

test('security headers present and unknown routes 404', async () => {
  const r = await fetch(`${base}/health`);
  assert.ok(r.headers.get('x-content-type-options'));
  assert.equal((await fetch(`${base}/nope`)).status, 404);
});

test('validation errors are friendly: a clear message plus per-field details, never raw internals', async () => {
  for (const [p, body] of [['/public/register', {}], ['/public/quote', { planKey: 5 }], ['/admin/auth/login', {}]]) {
    const r = await fetch(`${base}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    assert.equal(r.status, 422, p); assert.equal(j.error, 'Validation failed', p);
    assert.ok(Array.isArray(j.details) && j.details.length > 0 && j.details.every((d) => typeof d.field === 'string' && typeof d.message === 'string'), p);
    assert.ok(!JSON.stringify(j).includes('invalid_type'), 'no zod internals leak to the client');
  }
  const reg = await (await fetch(`${base}/public/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json();
  assert.ok(reg.details.some((d) => d.field === 'owner'));
});
