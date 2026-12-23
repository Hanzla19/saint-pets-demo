import { launch } from './launch.mjs';
import fs0 from 'fs'; fs0.mkdirSync('screenshots', { recursive: true }); import fs from 'fs'; import { PNG } from 'pngjs';
const U = 'http://127.0.0.1:5100'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await launch();
const issues = []; const ok = (c, m) => { console.log(c ? '  ok   ' : '  FAIL ', m); if (!c) issues.push(m); };
// a real "bill photo" to upload
const png = new PNG({ width: 600, height: 800 }); for (let y = 0; y < 800; y++) for (let x = 0; x < 600; x++) { const i = (600 * y + x) << 2; const t = y > 80 && y % 30 < 7 && x > 50 && x < 540 - (y * 5) % 200; png.data[i] = png.data[i + 1] = t ? 40 : 248; png.data[i + 2] = t ? 40 : 240; png.data[i + 3] = 255; }
fs.writeFileSync('screenshots/my-bill.png', PNG.sync.write(png));
function track(page, tag) { page.on('console', (m) => { if (m.type() === 'error' && !/404 \(Not Found\)|502 \(Bad Gateway\)|401 \(Unauthorized\)/.test(m.text())) issues.push(`[${tag}] console: ${m.text().slice(0, 200)}`); }); page.on('pageerror', (e) => issues.push(`[${tag}] pageerror: ${e.message.slice(0, 200)}`)); }

// ---------- 1. phone: menu, anchors, FAQ, plan selection ----------
console.log('PHONE: navigation');
let page = await browser.newPage(); track(page, 'phone'); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(U + '/', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => !document.getElementById('splash'));
await page.tap('button[aria-label="Open menu"]'); await sleep(900);
ok(await page.evaluate(() => !!document.querySelector('#mobile-menu')), 'hamburger opens the full-screen menu');
await page.screenshot({ path: 'screenshots/j-mobile-menu.png' });
const before = await page.evaluate(() => window.scrollY);
await page.evaluate(() => [...document.querySelectorAll('#mobile-menu a')].find((a) => /plans/i.test(a.textContent)).click()); await sleep(2500);
ok(await page.evaluate(() => !document.querySelector('#mobile-menu')), 'choosing a link closes the menu');
const planTop = await page.evaluate(() => Math.round(document.getElementById('plans').getBoundingClientRect().top));
ok(planTop >= 60 && planTop <= 100, `"Membership plans" link scrolls to the plans section (section top at ${planTop}px)`);
await page.evaluate(() => document.getElementById('faq').scrollIntoView()); await sleep(800);
await page.evaluate(() => [...document.querySelectorAll('#faq button')].find((b) => /multiple pets/i.test(b.textContent)).click()); await sleep(600);
ok(await page.evaluate(() => [...document.querySelectorAll('#faq button')].find((b) => /multiple pets/i.test(b.textContent)).getAttribute('aria-expanded') === 'true'), 'FAQ question expands');
await page.screenshot({ path: 'screenshots/j-mobile-faq.png' });
await page.evaluate(() => document.getElementById('plans').scrollIntoView()); await sleep(1500);
await page.evaluate(() => [...document.querySelectorAll('#plans a')].find((a) => /Select plan: 6-Month/.test(a.getAttribute('aria-label'))).click()); await sleep(1500);
ok(page.url().includes('/join?plan=6-month'), '"Select plan" opens the join page with the 6-month plan chosen');
ok(await page.evaluate(() => document.querySelector('input[name=plan]:checked')?.closest('label')?.textContent.includes('6')), 'the plan is preselected on the join page');
await page.close();

// ---------- 2. desktop: the join flow ----------
console.log('DESKTOP: join flow');
page = await browser.newPage(); track(page, 'join'); await page.setViewport({ width: 1280, height: 900 });
await page.goto(U + '/join?plan=3-month', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => !document.getElementById('splash')); await sleep(600);
const clickBtn = async (name) => page.evaluate((n) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === n).click(), name);
await clickBtn('Continue'); await sleep(300);
await clickBtn('Continue'); await sleep(400);
ok(await page.evaluate(() => document.body.textContent.includes('Enter your full name.')), 'empty "About you" step is blocked with a clear message');
await page.type('#fullName', 'Jane Doe'); await page.type('#email', 'jane@example.com'); await page.type('#phone', '619-555-0100'); await page.type('#city', 'San Diego'); await page.type('#state', 'CA'); await page.type('#zip', '92101');
await clickBtn('Continue'); await sleep(400);
await page.type('#pn0', 'Rex'); await page.type('#pt0', 'Dog'); await clickBtn('Add another pet'); await sleep(300); await page.type('#pn1', 'Mia'); await page.type('#pt1', 'Cat');
await clickBtn('Continue'); await sleep(1500);
const review = await page.evaluate(() => document.body.innerText);
ok(/\$227\.94/.test(review) && /Multiple-pet discount/.test(review), 'review step shows the server-calculated price with the discount ($227.94)');
await page.screenshot({ path: 'screenshots/j-join-review.png' });
await page.click('input[type=checkbox]'); await clickBtn('Pay securely'); await sleep(2000);
ok(await page.evaluate(() => /not configured|unavailable/i.test(document.querySelector('[role=alert]')?.textContent || '')), 'with Stripe not configured the customer sees a clear message (no crash, no blank page)');
await page.close();

// ---------- 3. a member submits a real bill photo ----------
console.log('DESKTOP: vet-bill request with a real photo upload');
page = await browser.newPage(); track(page, 'assist'); await page.setViewport({ width: 1280, height: 900 });
await page.goto(U + '/assistance', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => !document.getElementById('splash')); await sleep(400);
await page.type('#memberId', 'sp-k7m2q-9xwbd'); await page.type('#ownerName', 'alice active'); await page.type('#petName', 'Mia');
await page.type('#clinicName', 'Browser Test Vet'); await page.type('#clinicPhone', '619-555-0177'); await page.type('#clinicAddress', '5 Test Rd, San Diego'); await page.type('#billAmount', '$2,310.40');
const input = await page.$('input#bills'); await input.uploadFile('screenshots/my-bill.png'); await sleep(500);
ok(await page.evaluate(() => document.body.textContent.includes('my-bill.png')), 'chosen photo is listed with a remove button');
await page.screenshot({ path: 'screenshots/j-assist-form.png' });
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Send request').click()); await sleep(3500);
const reqNo = await page.evaluate(() => document.querySelector('[data-testid=request-number]')?.textContent);
ok(/^SR-/.test(reqNo || ''), `upload accepted: request number ${reqNo}`);
ok(await page.evaluate(() => /doesn.t mean the bill has been approved or paid/.test(document.body.textContent)), 'confirmation does not claim anything is paid');
await page.screenshot({ path: 'screenshots/j-assist-done.png' }); await page.close();

// ---------- 4. the owner signs in and works the request ----------
console.log('DESKTOP: owner works the request');
page = await browser.newPage(); track(page, 'admin'); await page.setViewport({ width: 1440, height: 900 }); page.on('request', (r) => { if (r.url().includes('/api/admin/auth')) console.log('   -> request', r.method(), r.url().replace(U, '')); }); page.on('response', (r) => { if (r.url().includes('/api/admin/auth')) console.log('   <- response', r.status(), r.url().replace(U, '')); }); page.on('requestfailed', (r) => console.log('   !! failed', r.url().replace(U, ''), r.failure()?.errorText));
await page.goto(U + '/admin/requests', { waitUntil: 'networkidle0' }); await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 30000 });
ok(page.url().includes('/admin/login'), 'signed-out visitors are sent to the login page');
await page.type('#adm-email', 'owner@saintpets.test'); await page.type('#adm-pass', 'a-long-test-password-1'); const t0 = Date.now(); await page.click('button[type=submit]'); await page.waitForFunction(() => location.pathname !== '/admin/login', { timeout: 40000 }).catch(() => {}); console.log('  button:', await page.evaluate(() => document.querySelector('button[type=submit]')?.textContent), '| fields:', await page.evaluate(() => [document.querySelector('#adm-email')?.value, document.querySelector('#adm-pass')?.value?.length])); console.log('  (sign-in took ' + (Date.now() - t0) + ' ms in this 1-core sandbox)'); await sleep(1500);
ok(page.url().endsWith('/admin/requests'), 'after sign-in the owner lands where they were going (url: ' + page.url().replace(U, '') + ' | alert: ' + (await page.evaluate(() => document.querySelector('[role=alert]')?.textContent || 'none')) + ')');
await page.screenshot({ path: 'screenshots/j-admin-requests.png' });
ok(await page.evaluate((n) => document.body.textContent.includes(n), reqNo), 'the new request appears in the queue');
await page.evaluate((n) => [...document.querySelectorAll('tr')].find((r) => r.textContent.includes(n)).click(), reqNo); await sleep(2500);
const thumbs = await page.evaluate(() => [...document.querySelectorAll('img[alt^="Uploaded"]')].map((i) => `${i.naturalWidth}x${i.naturalHeight}`));
ok(thumbs.length === 1 && thumbs[0] === '600x800', `the uploaded bill photo displays in the admin at its real size (${thumbs.join(',')})`);
await page.screenshot({ path: 'screenshots/j-admin-request.png' });
await page.select('#rd-status', 'under_review'); await page.type('#rd-snote', 'Checking the clinic details'); await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Update status').click()); await sleep(2000);
ok(await page.evaluate(() => /Under review/.test(document.querySelector('ol')?.textContent || '') && document.body.textContent.includes('member has been emailed')), 'status change is saved, recorded in history, and the owner is told the member was emailed');
await page.select('#rd-status', 'rejected'); await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Update status').click()); await sleep(800);
ok(await page.evaluate(() => document.body.textContent.includes('Add a note explaining the decision.')), 'rejecting without a reason is refused');
await page.goto(U + '/admin/qr', { waitUntil: 'networkidle0' }); await sleep(1500);
const qr = await page.evaluate(() => { const i = document.querySelector('img[alt^="QR"]'); return i ? [i.naturalWidth, i.naturalHeight] : null; });
ok(qr && qr[0] >= 512, `QR code image loads (${qr})`);
await page.screenshot({ path: 'screenshots/j-admin-qr.png' });
await page.goto(U + '/admin', { waitUntil: 'networkidle0' }); await sleep(1500); await page.screenshot({ path: 'screenshots/j-admin-dashboard.png' });
await page.goto(U + '/admin/members', { waitUntil: 'networkidle0' }); await sleep(1000);
await page.type('#m-q', 'luna'); await sleep(1500);
const rows = await page.evaluate(() => [...document.querySelectorAll('tbody tr')].map((r) => r.children[0].textContent.slice(0, 20)));
ok(rows.length === 1 && /Carla/.test(rows[0]), `searching a pet name ("luna") finds its owner: ${rows}`);
await page.screenshot({ path: 'screenshots/j-admin-members.png' });
const csv = await page.evaluate(async () => { const r = await fetch('/api/admin/members/export'); return [r.status, (await r.text()).split('\r\n')[0]]; }); ok(csv[0] === 200 && /Member ID/.test(csv[1]), 'CSV export works from the browser session');
await page.close();
console.log(issues.length ? '\nISSUES:\n' + [...new Set(issues)].join('\n') : '\nJourney complete. No failures, no console errors, no CSP violations.');
await browser.close();
