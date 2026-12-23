/**
 * FINAL ACCEPTANCE: the 18-step workflow from the project brief, end to end over real HTTP.
 * Real: website serving, API, database, validation, signed Stripe webhook verification, email rendering, file storage, QR code.
 * Simulated: only Stripe's network API (checkout session creation) and the mail transport.
 */
process.env.NODE_ENV = 'test'; process.env.JWT_SECRET = 'e'.repeat(40); process.env.STRIPE_SECRET_KEY = 'sk_test_fake'; process.env.STRIPE_WEBHOOK_SECRET = 'whsec_e2e';
process.env.ASSISTANCE_RATE_LIMIT = '1000'; process.env.SERVE_FRONTEND = 'true'; process.env.STORAGE_DRIVER = 'database';
const path = require('path'); const fs = require('fs');
process.env.FRONTEND_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
const DB = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/saintpets_e2e_' + Date.now();

const test = require('node:test'); const assert = require('node:assert/strict');
const mongoose = require('mongoose'); const bcrypt = require('bcryptjs'); const crypto = require('crypto');
const { PNG } = require('pngjs'); const jsQR = require('jsqr');
const app = require('../app'); const email = require('../services/email'); const notify = require('../services/notifications');
const { Stripe, setStripeClient } = require('../services/stripeClient');
const m = (n) => require(`../models/${n}`);
const [Admin, MembershipPlan] = ['Admin', 'MembershipPlan'].map(m);

let server, base, api, cookie = '', dbUp = false; const sent = []; const sessions = [];
const hasSite = fs.existsSync(path.join(process.env.FRONTEND_DIST, 'index.html'));
const t = (n, f) => test(n, async (c) => { if (!dbUp) return c.skip('no database'); await f(c); });
const j = (method, p, body, headers = {}) => fetch(api + p, { method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }), ...headers }, body: body ? JSON.stringify(body) : undefined });
const getJ = async (p) => (await j('GET', p)).json();
async function stripeEvent(type, object) {
  const payload = JSON.stringify({ id: 'evt_' + crypto.randomBytes(6).toString('hex'), object: 'event', type, data: { object } });
  return fetch(api + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET }) }, body: payload });
}
const S = {}; // shared story state
const PNGBYTES = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 9)]);

test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; }
  await Promise.all(Object.values(mongoose.models).map((x) => x.init()));
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`; api = `${base}/api`;
  email.setTransport({ sendMail: async (msg) => { sent.push(msg); return {}; } });
  setStripeClient({ checkout: { sessions: { create: async (p) => { const s = { id: 'cs_test_' + crypto.randomBytes(12).toString('hex'), url: 'https://checkout.stripe.test/pay' }; sessions.push({ ...s, params: p }); return s; }, expire: async () => ({}) } }, subscriptions: { update: async () => ({}), cancel: async () => ({}) } });
  await Admin.create({ email: 'owner@saintpets.test', passwordHash: await bcrypt.hash('correct-horse-battery', 10) });
  for (const [i, mo] of [3, 6, 12].entries()) await MembershipPlan.create({ key: `${mo}-month`, name: `${mo}-Month Membership`, durationMonths: mo, monthlyPriceCents: 3999, sortOrder: i, features: ['Access to 24/7 human support'] });
});
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); } });

t('1-2. A visitor opens the website and can see the plans and how it works', async (c) => {
  if (!hasSite) c.diagnostic('frontend/dist missing: run "npm run build" to include the website check');
  else { const r = await fetch(base + '/'); assert.equal(r.status, 200); assert.match(await r.text(), /<div id="root">/); assert.equal((await fetch(base + '/join')).status, 200); }
  const plans = await (await fetch(api + '/public/plans')).json();
  assert.deepEqual(plans.plans.map((p) => [p.durationMonths, p.monthlyPriceCents, p.fullTermPriceCents]), [[3, 3999, 11997], [6, 3999, 23994], [12, 3999, 47988]]);
  const count = await (await fetch(api + '/public/member-count')).json(); assert.equal(count.confirmed, 0); assert.equal(count.target, 500);
});

t('before launch: registration is refused until the owner chooses a billing model and opens it', async () => {
  const r = await j('POST', '/public/register', { owner: { fullName: 'Jane Doe', email: 'jane@example.com', phone: '619-555-0100', address: { city: 'San Diego', state: 'CA', zip: '92101' } }, pets: [{ name: 'Rex', animalType: 'Dog' }], planKey: '3-month', acceptTerms: true });
  assert.equal(r.status, 409);
});

t('13. The admin signs in securely and prepares the launch (billing model, discount, contact details, website address)', async () => {
  assert.equal((await j('GET', '/admin/stats')).status, 401);
  const login = await j('POST', '/admin/auth/login', { email: 'owner@saintpets.test', password: 'correct-horse-battery' });
  assert.equal(login.status, 200); cookie = login.headers.getSetCookie()[0].split(';')[0]; assert.match(login.headers.getSetCookie()[0], /HttpOnly/i);
  assert.equal((await j('PUT', '/admin/settings', { billingModel: 'upfront', liveCheckoutEnabled: true, supportPhone: '(619) 555-0100', supportEmail: 'help@saintpets.test', notifyEmail: 'alerts@saintpets.test', siteUrl: 'https://saintpets.example' })).status, 200);
  assert.equal((await j('POST', '/admin/discounts', { name: 'Multi-pet', enabled: true, type: 'percent', value: 10, minPets: 2, appliesTo: 'additional_pets' })).status, 201);
});

t('3-7. The visitor picks a plan, registers two pets, sees the correct discounted price, and is sent to Stripe Checkout', async () => {
  const q = await (await j('POST', '/public/quote', { planKey: '3-month', petCount: 2 })).json();
  assert.equal(q.amountDueNowCents, 22794); assert.equal(q.quote.discountMonthlyCents, 400);
  const r = await j('POST', '/public/register', { owner: { fullName: 'Jane Doe', email: 'jane@example.com', phone: '619-555-0100', address: { line1: '1 Main St', city: 'San Diego', state: 'CA', zip: '92101' } }, pets: [{ name: 'Rex', animalType: 'Dog', breed: 'Lab' }, { name: 'Mia', animalType: 'Cat' }], planKey: '3-month', acceptTerms: true, amount: 1 });
  assert.equal(r.status, 201); const b = await r.json();
  assert.equal(b.amountDueNowCents, 22794); assert.equal(sessions.at(-1).params.line_items[0].price_data.unit_amount, 22794); assert.match(b.checkoutUrl, /^https:\/\/checkout\.stripe\.test/);
  S.sessionId = sessions.at(-1).id;
  assert.equal((await (await fetch(api + '/public/member-count')).json()).confirmed, 0, 'unpaid registrations never count');
  const st = await (await fetch(`${api}/public/registration-status?session_id=${S.sessionId}`)).json(); assert.equal(st.status, 'pending'); assert.equal(st.memberId, undefined);
});

t('8-12. Stripe confirms payment through a SIGNED webhook: membership activates, Member ID is issued, counter updates, once only', async () => {
  const forged = await fetch(api + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=forged' }, body: JSON.stringify({ id: 'evt_x', type: 'checkout.session.completed', data: { object: { id: S.sessionId, payment_status: 'paid' } } }) });
  assert.equal(forged.status, 400);
  assert.equal((await (await fetch(api + '/public/member-count')).json()).confirmed, 0, 'a forged "paid" message changes nothing');
  sent.length = 0;
  const paid = { id: S.sessionId, mode: 'payment', payment_status: 'paid', amount_total: 22794, payment_intent: 'pi_e2e', customer: 'cus_e2e' };
  assert.equal((await stripeEvent('checkout.session.completed', paid)).status, 200);
  assert.equal((await stripeEvent('checkout.session.completed', paid)).status, 200); // Stripe re-delivers: no double counting
  await notify.flush();
  const st = await (await fetch(`${api}/public/registration-status?session_id=${S.sessionId}`)).json();
  assert.equal(st.status, 'confirmed'); assert.match(st.memberId, /^SP-[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/); S.memberId = st.memberId;
  assert.equal(Math.round((new Date(st.endDate) - new Date(st.startDate)) / 864e5 / 30), 3);
  const count = await (await fetch(api + '/public/member-count')).json(); assert.equal(count.confirmed, 1); assert.equal(count.remaining, 499);
  assert.equal(sent.length, 1); assert.equal(sent[0].to, 'jane@example.com'); assert.ok(sent[0].text.includes(S.memberId), 'welcome email carries the Member ID');
});

t('14-15. The admin finds the new member, sees both pets, the payment, the plan and the discount', async () => {
  const byName = (await getJ('/admin/members?q=jane')).items; assert.equal(byName.length, 1);
  assert.deepEqual((await getJ('/admin/members?q=mia')).items.map((x) => x.memberId), [S.memberId]); // found by pet name
  assert.deepEqual((await getJ(`/admin/members?q=${S.memberId}`)).items.map((x) => x.fullName), ['Jane Doe']);
  const md = await getJ(`/admin/members/${byName[0].id}`);
  assert.deepEqual(md.pets.map((p) => p.name), ['Rex', 'Mia']); assert.equal(md.memberships[0].effectiveStatus, 'active'); assert.equal(md.memberships[0].pricing.discount.name, 'Multi-pet');
  const pay = await getJ('/admin/payments'); assert.equal(pay.items[0].amountCents, 22794); assert.equal(pay.items[0].status, 'succeeded'); assert.equal(pay.items[0].reference, 'pi_e2e');
  const stats = await getJ('/admin/stats'); assert.equal(stats.totals.members, 1); assert.equal(stats.totals.activeMemberships, 1); assert.equal(stats.totals.pets, 2); assert.equal(stats.totals.revenueCents, 22794); assert.equal(stats.target.confirmed, 1);
  const csv = await (await j('GET', '/admin/members/export')).text(); assert.ok(csv.includes(S.memberId) && csv.includes('Rex; Mia'));
});

t('16. The member submits a vet bill with photos; our team is alerted; the member gets a careful confirmation', async () => {
  sent.length = 0;
  const fd = new FormData();
  Object.entries({ memberId: S.memberId, ownerName: 'jane doe', petName: 'rex', clinicName: 'Happy Paws Vet', clinicAddress: '12 Main St, San Diego, CA', clinicPhone: '619-555-0123', billAmount: '1,840.00', description: 'Emergency surgery' }).forEach(([k, v]) => fd.append(k, v));
  fd.append('bills', new Blob([PNGBYTES], { type: 'image/png' }), 'bill-page-1.png');
  const r = await fetch(api + '/public/assistance', { method: 'POST', body: fd }); assert.equal(r.status, 201); S.requestNumber = (await r.json()).requestNumber;
  await notify.flush();
  assert.deepEqual(sent.map((s) => s.to).sort(), ['alerts@saintpets.test', 'jane@example.com']);
  assert.match(sent.find((s) => s.to === 'jane@example.com').text, /does not mean the bill has been approved or paid/);
});

t('17. The admin reviews the request, opens the bill photo, works it through to approval; the member is kept informed', async () => {
  const list = await getJ('/admin/assistance?open=true'); assert.equal(list.items.length, 1); assert.equal(list.items[0].requestNumber, S.requestNumber); assert.equal((await getJ('/admin/stats')).totals.openRequests, 1);
  const d = await getJ(`/admin/assistance/${list.items[0].id}`); assert.equal(d.billAmountCents, 184000); assert.equal(d.pet.name, 'Rex'); assert.equal(d.clinic.name, 'Happy Paws Vet');
  const file = await j('GET', `/admin/documents/${d.documents[0].id}`); assert.equal(file.status, 200); assert.deepEqual(Buffer.from(await file.arrayBuffer()), PNGBYTES);
  sent.length = 0;
  for (const [status, note] of [['under_review'], ['contacting_clinic', 'Left voicemail'], ['approved', 'Clinic confirmed']]) assert.equal((await j('PATCH', `/admin/assistance/${d.id}/status`, { status, ...(note && { note }) })).status, 200);
  await notify.flush(); assert.equal(sent.filter((s) => s.to === 'jane@example.com').length, 3);
  assert.deepEqual((await getJ(`/admin/assistance/${d.id}`)).history.map((h) => h.status), ['new', 'under_review', 'contacting_clinic', 'approved']);
  // the 30-day rule is now in force for this membership
  const again = new FormData(); Object.entries({ memberId: S.memberId, ownerName: 'Jane Doe', petName: 'Mia', clinicName: 'V', clinicAddress: 'A', clinicPhone: '619-555-0123', billAmount: '20' }).forEach(([k, v]) => again.append(k, v)); again.append('bills', new Blob([PNGBYTES]), 'b.png');
  const blocked = await fetch(api + '/public/assistance', { method: 'POST', body: again }); assert.equal(blocked.status, 409); assert.match((await blocked.json()).error, /can be used again on/);
});

t('18. The QR code opens the correct registration page on the real website address', async () => {
  const info = await getJ('/admin/qr/info'); assert.equal(info.url, 'https://saintpets.example/join?src=qr'); assert.equal(info.warning, null);
  const img = PNG.sync.read(Buffer.from(await (await j('GET', '/admin/qr?format=png&size=900')).arrayBuffer()));
  assert.equal(jsQR(new Uint8ClampedArray(img.data), img.width, img.height).data, 'https://saintpets.example/join?src=qr');
  assert.match(await (await j('GET', '/admin/qr?format=svg')).text(), /<svg/);
});

t('Refund safety: a full refund removes the member from the goal count and revokes the membership', async () => {
  assert.equal((await stripeEvent('charge.refunded', { id: 'ch_e2e', payment_intent: 'pi_e2e', amount_refunded: 22794 })).status, 200);
  assert.equal((await (await fetch(api + '/public/member-count')).json()).confirmed, 0);
  assert.equal((await getJ('/admin/payments')).items[0].status, 'refunded');
});
