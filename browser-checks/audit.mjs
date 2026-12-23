import { launch } from './launch.mjs';
import fs0 from 'fs'; fs0.mkdirSync('screenshots', { recursive: true }); import fs from 'fs';
const axeSrc = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const browser = await launch();
const U = 'http://127.0.0.1:5100';
const page = await browser.newPage(); await page.setBypassCSP(true); await page.setViewport({ width: 1440, height: 900 });
const msgs = []; page.on('pageerror', (e) => msgs.push('PAGEERROR ' + e.message.slice(0, 160))); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) msgs.push('console: ' + m.text().slice(0, 160)); });
const results = [];
async function audit(name, path, prep) {
  await page.goto(U + path, { waitUntil: 'networkidle0', timeout: 60000 }); await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 10000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1200)); if (prep) await prep();
  await page.evaluate(axeSrc);
  const r = await page.evaluate(async () => { const x = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }); return x.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, sample: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.any[0]?.message || n.all[0]?.message || n.none[0]?.message || '').slice(0, 110)) })); });
  results.push({ name, v: r }); console.log(`${name.padEnd(26)} ${r.length ? r.map((v) => `${v.id}(${v.n})`).join(', ') : 'no violations'}`);
}
await audit('home', '/'); await audit('join step 1', '/join'); await audit('assistance form', '/assistance'); await audit('privacy (placeholder)', '/privacy'); await audit('404', '/nope'); await audit('admin login', '/admin/login');
// sign in (the real login form was verified separately; here we just need the session cookie)
await page.goto(U + '/admin/login', { waitUntil: 'networkidle0' });
await page.evaluate(async () => { await fetch('/api/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'owner@saintpets.test', password: 'a-long-test-password-1' }) }); });
const ids = await page.evaluate(async () => { const m = await (await fetch('/api/admin/members?q=alice')).json(); const r = await (await fetch('/api/admin/assistance')).json(); return { member: m.items[0].id, request: r.items[0].id }; });
for (const [n, p] of [['admin dashboard', '/admin'], ['admin members', '/admin/members'], ['admin member detail', `/admin/members/${ids.member}`], ['admin pets', '/admin/pets'], ['admin memberships', '/admin/memberships'], ['admin payments', '/admin/payments'], ['admin discounts', '/admin/discounts'], ['admin requests', '/admin/requests'], ['admin request detail', `/admin/requests/${ids.request}`], ['admin settings', '/admin/settings'], ['admin QR', '/admin/qr'], ['admin audit', '/admin/audit']]) await audit(n, p);
fs.writeFileSync('screenshots/axe.json', JSON.stringify(results, null, 1));
// phone-width overflow on every admin page
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
for (const p of ['/admin', '/admin/members', `/admin/members/${ids.member}`, '/admin/pets', '/admin/memberships', '/admin/payments', '/admin/discounts', '/admin/requests', `/admin/requests/${ids.request}`, '/admin/settings', '/admin/qr', '/admin/audit', '/', '/join', '/assistance']) { await page.goto(U + p, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 800)); const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 0) msgs.push(`page-level horizontal overflow ${o}px on ${p} (390px wide)`); }
console.log('\nJS errors / overflow:', msgs.length ? '\n' + msgs.join('\n') : 'none');
await browser.close();
