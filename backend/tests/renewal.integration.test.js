process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'r'.repeat(40);
process.env.PUBLIC_SITE_URL = 'http://localhost:5173';
const DB = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/saintpets_renew_' + Date.now();

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const app = require('../app');
const email = require('../services/email');
const notify = require('../services/notifications');
const { setStripeClient } = require('../services/stripeClient');
const { handleStripeEvent } = require('../services/paymentService');
const { sendExpiryReminders } = require('../services/reminderService');
const m = (n) => require(`../models/${n}`);
const [Admin, Member, Pet, Membership, MembershipPlan, Payment, WebsiteSettings, Discount] =
  ['Admin', 'Member', 'Pet', 'Membership', 'MembershipPlan', 'Payment', 'WebsiteSettings', 'Discount'].map(m);

let server, api, cookie = '', dbUp = false; const day = 86400000; const now = Date.now();
const sent = []; let mailDown = false; const stripeCalls = { create: [], expire: [], subUpdate: [] };
const D = {};

const call = (method, p, body, hdr = {}) => fetch(api + p, { method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }), ...hdr }, body: body ? JSON.stringify(body) : undefined });
const t = (name, fn) => test(name, async (c) => { if (!dbUp) return c.skip('no database'); await fn(c); });
const tokenFor = (msId, opts = {}) => jwt.sign({ sub: String(msId), purpose: 'renew', ...opts.claims }, opts.key || `${process.env.JWT_SECRET}:renewal-link`, { expiresIn: opts.expiresIn ?? '30d' });
const count = async () => (await (await fetch(api + '/public/member-count')).json()).confirmed;

async function person(id, name, petNames, ms) {
  const member = await Member.create({ memberId: id, fullName: name, email: `${id.toLowerCase()}@x.com`, phone: '619-555-0100', address: { city: 'San Diego', state: 'CA', zip: '92101' }, status: 'active' });
  const pets = await Pet.insertMany(petNames.map((n) => ({ member: member._id, name: n, animalType: 'Dog' })));
  const membership = await Membership.create({ member: member._id, plan: D.plan3._id, pets: pets.map((p) => p._id), durationMonths: 3, billingModel: 'upfront', ...ms });
  return { member, pets, membership };
}
async function complete(sessionId, extra = {}) {
  const p = await Payment.findOne({ stripeCheckoutSessionId: sessionId });
  await handleStripeEvent({ id: 'evt_' + crypto.randomBytes(5).toString('hex'), type: 'checkout.session.completed', data: { object: { id: sessionId, mode: 'payment', payment_status: 'paid', amount_total: p.amountCents, payment_intent: 'pi_' + sessionId.slice(-8), customer: 'cus_x', ...extra } } });
  await notify.flush();
}

test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; }
  await Promise.all(Object.values(mongoose.models).map((x) => x.init()));
  server = app.listen(0); api = `http://127.0.0.1:${server.address().port}/api`;
  email.setTransport({ sendMail: async (msg) => { if (mailDown) throw new Error('smtp down'); sent.push(msg); return {}; } });
  setStripeClient({ checkout: { sessions: {
    create: async (p) => { stripeCalls.create.push(p); return { id: 'cs_test_' + crypto.randomBytes(10).toString('hex'), url: 'https://checkout.stripe.test/x' }; },
    expire: async (id) => { stripeCalls.expire.push(id); return {}; } } },
  subscriptions: { update: async (id, p) => { stripeCalls.subUpdate.push([id, p]); return {}; }, cancel: async () => ({}) } });
  await Admin.create({ email: 'owner@saintpets.test', passwordHash: await bcrypt.hash('correct-horse-battery', 10) });
  await WebsiteSettings.get();
  await WebsiteSettings.updateOne({ singleton: 'main' }, { billingModel: 'upfront', liveCheckoutEnabled: true, siteUrl: 'https://saintpets.example', supportEmail: 'help@saintpets.test', supportPhone: '(619) 555-0100', expiryReminderDays: 14 });
  D.plan3 = await MembershipPlan.create({ key: '3-month', name: '3-Month Membership', durationMonths: 3, monthlyPriceCents: 3999, sortOrder: 0 });
  D.plan6 = await MembershipPlan.create({ key: '6-month', name: '6-Month Membership', durationMonths: 6, monthlyPriceCents: 3999, sortOrder: 1 });
  D.alice = await person('SP-AAAAA-AAAAA', 'Alice Active', ['Rex', 'Mia'], { status: 'active', startDate: new Date(now - 70 * day), endDate: new Date(now + 20 * day) });
  D.ed = await person('SP-EEEEE-EEEEE', 'Ed Expired', ['Echo'], { status: 'expired', startDate: new Date(now - 120 * day), endDate: new Date(now - 10 * day) });
  const login = await call('POST', '/admin/auth/login', { email: 'owner@saintpets.test', password: 'correct-horse-battery' });
  cookie = login.headers.getSetCookie()[0].split(';')[0]; D.adminToken = cookie.split('=')[1];
});
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); } });

t('admin can create a shareable renewal link and optionally email it; anonymous users cannot', async () => {
  const anon = await fetch(`${api}/admin/memberships/${D.alice.membership.id}/renewal-link`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(anon.status, 401);
  const r = await call('POST', `/admin/memberships/${D.alice.membership.id}/renewal-link`, {});
  assert.equal(r.status, 201); const b = await r.json();
  assert.match(b.url, /^https:\/\/saintpets\.example\/renew\/[\w-]+\.[\w-]+\.[\w-]+$/); assert.equal(b.expiresInDays, 30); assert.equal(b.emailed, false);
  sent.length = 0;
  await call('POST', `/admin/memberships/${D.alice.membership.id}/renewal-link`, { send: true }); await notify.flush();
  assert.equal(sent.length, 1); assert.equal(sent[0].to, 'sp-aaaaa-aaaaa@x.com'); assert.match(sent[0].text, /https:\/\/saintpets\.example\/renew\//);
  const pending = await Membership.create({ member: D.alice.member._id, plan: D.plan3._id, durationMonths: 3, billingModel: 'upfront', status: 'pending' });
  assert.equal((await call('POST', `/admin/memberships/${pending.id}/renewal-link`, {})).status, 409);
  await pending.deleteOne();
});

t('renewal links are tamper-proof: forged, wrong-purpose, wrong-key and admin-session tokens are all refused; expired ones say so', async () => {
  const info = (tok) => fetch(`${api}/public/renewal/${tok}`);
  assert.equal((await info('garbage')).status, 404);
  assert.equal((await info(tokenFor(D.alice.membership.id, { key: 'wrong-key-wrong-key-wrong-key-12345' }))).status, 404);
  assert.equal((await info(tokenFor(D.alice.membership.id, { claims: { purpose: 'admin' } }))).status, 404);
  assert.equal((await info(D.adminToken)).status, 404);                                  // an admin login token can't be used as a renewal link
  const exp = await info(tokenFor(D.alice.membership.id, { expiresIn: -60 })); assert.equal(exp.status, 410); assert.match((await exp.json()).error, /expired/);
  assert.equal((await info(tokenFor('000000000000000000000000'))).status, 404);
});

t('the renewal page data lists only that member’s pets, plans and the current term; it exposes no contact details', async () => {
  const r = await fetch(`${api}/public/renewal/${tokenFor(D.alice.membership.id)}`); assert.equal(r.status, 200);
  const b = await r.json();
  assert.equal(b.firstName, 'Alice'); assert.deepEqual(b.pets.map((p) => p.name).sort(), ['Mia', 'Rex']); assert.equal(b.plans.length, 2);
  assert.equal(b.current.status, 'active'); assert.equal(b.defaultPlanKey, '3-month'); assert.equal(b.checkoutOpen, true);
  const text = JSON.stringify(b); for (const leak of ['@x.com', '619-555-0100', 'SP-AAAAA', 'stripe', 'address']) assert.ok(!text.includes(leak), leak);
});

t('early renewal: pending term chains onto the current one, reuses the same pets, charges the server-side price', async () => {
  const petsBefore = await Pet.countDocuments();
  const tok = tokenFor(D.alice.membership.id);
  assert.equal((await call('POST', `/public/renewal/${tok}`, { planKey: '6-month', petIds: ['0'.repeat(24)] })).status, 422);       // pet that isn't theirs
  assert.equal((await call('POST', `/public/renewal/${tok}`, { planKey: 'nope' })).status, 404);
  const r = await call('POST', `/public/renewal/${tok}`, { planKey: '6-month', amount: 1, amountCents: 1 });
  assert.equal(r.status, 201); const b = await r.json();
  assert.equal(b.amountDueNowCents, 3999 * 2 * 6);                                                                                  // 2 pets x 6 months, no discount configured
  assert.equal(stripeCalls.create.at(-1).line_items[0].price_data.unit_amount, 3999 * 2 * 6);
  assert.match(stripeCalls.create.at(-1).line_items[0].price_data.product_data.name, /renewal/);
  const renewal = await Membership.findOne({ renewalOf: D.alice.membership._id });
  assert.equal(renewal.status, 'pending'); assert.equal(+renewal.startDate, +D.alice.membership.endDate); assert.equal(renewal.pets.length, 2);
  assert.equal(await Pet.countDocuments(), petsBefore, 'renewal must not duplicate pets');
  assert.equal(await count(), 1, 'a pending renewal is not counted');
  D.renewalId = renewal.id; D.firstSession = stripeCalls.create.at(-1);

  // Retrying reuses the same pending renewal and expires the earlier checkout session
  const retry = await call('POST', `/public/renewal/${tok}`, { planKey: '3-month', petIds: [D.alice.pets[0].id] }); assert.equal(retry.status, 201);
  assert.equal(await Membership.countDocuments({ renewalOf: D.alice.membership._id }), 1);
  assert.equal((await Membership.findById(D.renewalId)).pets.length, 1);
  assert.equal(stripeCalls.expire.length, 1);
});

t('paying the renewal extends coverage from the old end date, counts the owner once, and sends a renewal email', async () => {
  const pay = await Payment.findOne({ membership: D.renewalId, status: 'pending' });
  sent.length = 0; await complete(pay.stripeCheckoutSessionId);
  const renewal = await Membership.findById(D.renewalId);
  assert.equal(renewal.status, 'active');
  assert.equal(+renewal.startDate, +D.alice.membership.endDate);
  assert.equal(renewal.endDate.toISOString().slice(0, 10), new Date(new Date(D.alice.membership.endDate).setUTCMonth(new Date(D.alice.membership.endDate).getUTCMonth() + 3)).toISOString().slice(0, 10));
  assert.equal(await count(), 1, 'same owner with two active memberships is still one member');
  await WebsiteSettings.updateOne({ singleton: 'main' }, { countMode: 'paid_memberships' }); assert.equal(await count(), 2);
  await WebsiteSettings.updateOne({ singleton: 'main' }, { countMode: 'unique_owners' });
  assert.equal(sent.length, 1); assert.match(sent[0].subject, /renewed/); assert.match(sent[0].text, /SP-AAAAA-AAAAA/);
  const again = await fetch(`${api}/public/renewal/${tokenFor(D.alice.membership.id)}`); assert.equal(again.status, 409); assert.match((await again.json()).error, /already been renewed/);
  const status = await (await fetch(`${api}/public/registration-status?session_id=${pay.stripeCheckoutSessionId}`)).json(); assert.equal(status.status, 'confirmed');
});

t('renewing after expiry starts the new term at payment time', async () => {
  const tok = tokenFor(D.ed.membership.id);
  const b = await (await call('POST', `/public/renewal/${tok}`, { planKey: '3-month' })).json(); assert.equal(b.amountDueNowCents, 3999 * 3);
  const renewal = await Membership.findOne({ renewalOf: D.ed.membership._id }); assert.equal(renewal.startDate, undefined);
  assert.equal(await count(), 1);
  await complete((await Payment.findOne({ membership: renewal._id })).stripeCheckoutSessionId);
  const done = await Membership.findById(renewal._id);
  assert.ok(Math.abs(done.startDate - Date.now()) < 60000); assert.equal(await count(), 2);
  assert.equal((await Member.findById(D.ed.member._id)).status, 'active');
});

t('monthly renewal bills exactly N times: the subscription ends N months after BILLING starts, not after the (future) term start', async () => {
  await WebsiteSettings.updateOne({ singleton: 'main' }, { billingModel: 'monthly' });
  const bob = await person('SP-BBBBB-BBBBB', 'Bob Monthly', ['Buddy'], { status: 'active', startDate: new Date(now - 60 * day), endDate: new Date(now + 30 * day) });
  await call('POST', `/public/renewal/${tokenFor(bob.membership.id)}`, { planKey: '3-month' });
  assert.equal(stripeCalls.create.at(-1).mode, 'subscription'); assert.equal(stripeCalls.create.at(-1).line_items[0].price_data.unit_amount, 3999);
  const renewal = await Membership.findOne({ renewalOf: bob.membership._id });
  await complete((await Payment.findOne({ membership: renewal._id })).stripeCheckoutSessionId, { mode: 'subscription', subscription: 'sub_bob', invoice: 'in_bob1', payment_intent: undefined });
  const [, p] = stripeCalls.subUpdate.at(-1);
  const cancelAt = p.cancel_at * 1000;
  const expected = Date.now() + 3 * 30 * day - day;
  assert.ok(Math.abs(cancelAt - expected) < 5 * day, 'cancel_at must be about 3 months (minus a day) after now');
  assert.ok(cancelAt < +(await Membership.findById(renewal._id)).endDate - 20 * day, 'and well before the chained term end (which started 30 days out)');
  await WebsiteSettings.updateOne({ singleton: 'main' }, { billingModel: 'upfront' });
});

t('SAFETY: a fresh sign-up by a lapsed member never reuses a pending renewal or deletes their existing pets', async () => {
  const zed = await person('SP-ZZZZZ-ZZZZZ', 'Zed Lapsed', ['Oldie'], { status: 'expired', startDate: new Date(now - 200 * day), endDate: new Date(now - 20 * day) });
  await call('POST', `/public/renewal/${tokenFor(zed.membership.id)}`, { planKey: '3-month' });   // leaves a pending renewal
  const petsBefore = await Pet.find({ member: zed.member._id });
  const reg = await call('POST', '/public/register', { owner: { fullName: 'Zed Lapsed', email: zed.member.email, phone: '619-555-0100', address: { city: 'San Diego', state: 'CA', zip: '92101' } }, pets: [{ name: 'Newbie', animalType: 'Cat' }], planKey: '3-month', acceptTerms: true });
  assert.equal(reg.status, 201);
  const stillThere = await Pet.find({ member: zed.member._id, name: 'Oldie' }); assert.equal(stillThere.length, 1, 'the original pet must survive');
  assert.equal(await Membership.countDocuments({ member: zed.member._id, renewalOf: zed.membership._id }), 1);
  assert.equal(await Membership.countDocuments({ member: zed.member._id, status: 'pending' }), 2); // the renewal and the new sign-up stay separate
  assert.equal(petsBefore.length, 1);
});

t('payment emails: welcome once (with Member ID, escaped), receipts for renewals only, failure notice once', async () => {
  const sam = await person('SP-SSSSS-SSSSS', '<i>Sam</i> Smith', ['Spot'], { status: 'pending', billingModel: 'monthly', durationMonths: 3 });
  await Member.updateOne({ _id: sam.member._id }, { status: 'pending' });
  const pay = await Payment.create({ member: sam.member._id, membership: sam.membership._id, amountCents: 3999, status: 'pending', stripeCheckoutSessionId: 'cs_test_samsamsamsam' });
  sent.length = 0;
  const ev = { mode: 'subscription', payment_status: 'paid', amount_total: 3999, subscription: 'sub_sam', invoice: 'in_sam1', customer: 'cus_sam', id: 'cs_test_samsamsamsam' };
  await handleStripeEvent({ id: 'evt_s1', type: 'checkout.session.completed', data: { object: ev } });
  await handleStripeEvent({ id: 'evt_s2', type: 'checkout.session.completed', data: { object: ev } }); // redelivery
  await notify.flush();
  assert.equal(sent.length, 1, 'one welcome email only, however many times Stripe redelivers');
  assert.match(sent[0].subject, /Welcome to Saint Pets/); assert.match(sent[0].text, /SP-SSSSS-SSSSS/); assert.match(sent[0].text, /\$39\.99/);
  assert.ok(!sent[0].html.includes('<i>Sam') && sent[0].html.includes('&lt;i&gt;Sam&lt;/i&gt;'));
  assert.match(sent[0].html, /\(619\) 555-0100/); // support number from Settings is included

  sent.length = 0;
  const cycle = { id: 'in_sam2', subscription: 'sub_sam', billing_reason: 'subscription_cycle', amount_paid: 3999, amount_due: 3999, payment_intent: 'pi_sam2' };
  await handleStripeEvent({ id: 'evt_c1', type: 'invoice.paid', data: { object: cycle } });
  await handleStripeEvent({ id: 'evt_c2', type: 'invoice.paid', data: { object: cycle } }); await notify.flush();
  assert.equal(sent.length, 1); assert.match(sent[0].subject, /payment received/); assert.equal(await Payment.countDocuments({ stripeInvoiceId: 'in_sam2' }), 1);
  const paidAt = (await Payment.findOne({ stripeInvoiceId: 'in_sam2' })).paidAt;
  await handleStripeEvent({ id: 'evt_c3', type: 'invoice.paid', data: { object: cycle } });
  assert.equal(+(await Payment.findOne({ stripeInvoiceId: 'in_sam2' })).paidAt, +paidAt, 'redelivery must not move the payment date');

  sent.length = 0;
  const failed = { id: 'in_sam3', subscription: 'sub_sam', billing_reason: 'subscription_cycle', amount_due: 3999 };
  await handleStripeEvent({ id: 'evt_f1', type: 'invoice.payment_failed', data: { object: failed } });
  await handleStripeEvent({ id: 'evt_f2', type: 'invoice.payment_failed', data: { object: { ...failed, attempt_count: 2 } } }); await notify.flush();
  assert.equal(sent.length, 1); assert.match(sent[0].subject, /did not go through/); assert.equal((await Membership.findById(sam.membership._id)).status, 'past_due');
  // a card declined on Stripe's own page is shown there; no email for that
  sent.length = 0; await handleStripeEvent({ id: 'evt_d1', type: 'payment_intent.payment_failed', data: { object: { metadata: { paymentId: String(pay._id) }, last_payment_error: { message: 'declined' } } } }); await notify.flush();
  assert.equal(sent.length, 0);
});

t('expiry reminders: sent once inside the window, skip renewed members, retry after an email failure, can be switched off', async () => {
  const rita = await person('SP-RRRRR-RRRRR', 'Rita Soon', ['Rio'], { status: 'active', startDate: new Date(now - 80 * day), endDate: new Date(now + 10 * day) });
  const far = await person('SP-FFFFF-FFFFF', 'Far Away', ['Far'], { status: 'active', startDate: new Date(now - 10 * day), endDate: new Date(now + 80 * day) });
  const una = await person('SP-UUUUU-UUUUU', 'Una Renewed', ['Uno'], { status: 'active', startDate: new Date(now - 85 * day), endDate: new Date(now + 5 * day) });
  await Membership.create({ member: una.member._id, plan: D.plan3._id, pets: una.pets.map((p) => p._id), durationMonths: 3, billingModel: 'upfront', status: 'active', startDate: new Date(now + 5 * day), endDate: new Date(now + 95 * day), renewalOf: una.membership._id });
  await Membership.updateMany({ _id: { $in: [D.alice.membership._id, D.ed.membership._id] } }, { expiryReminderSentAt: new Date() }); // other fixtures: out of the way
  await Membership.updateMany({ endDate: { $lt: new Date(now + 12 * day), $gt: new Date() }, _id: { $nin: [rita.membership._id, una.membership._id] } }, { expiryReminderSentAt: new Date() });
  sent.length = 0;
  const r1 = await sendExpiryReminders(); await notify.flush();
  assert.equal(r1.sent, 1); assert.equal(r1.skipped, 1);
  const mail = sent.find((s) => s.to === 'sp-rrrrr-rrrrr@x.com'); assert.ok(mail); assert.match(mail.subject, /ends soon/);
  assert.ok(!sent.some((s) => s.to === 'sp-fffff-fffff@x.com') && !sent.some((s) => s.to === 'sp-uuuuu-uuuuu@x.com'));
  const link = /https:\/\/saintpets\.example\/renew\/([\w.-]+)/.exec(mail.text)[1];
  assert.equal((await fetch(`${api}/public/renewal/${link}`)).status, 200); // the link in the email really works
  const r2 = await sendExpiryReminders(); assert.equal(r2.sent, 0); // never twice

  const vic = await person('SP-VVVVV-VVVVV', 'Vic Retry', ['Vee'], { status: 'active', startDate: new Date(now - 87 * day), endDate: new Date(now + 3 * day) });
  mailDown = true; const bad = await sendExpiryReminders(); assert.equal(bad.failed, 1);
  assert.equal((await Membership.findById(vic.membership._id)).expiryReminderSentAt, null, 'a failed send must be retried later');
  mailDown = false; sent.length = 0; assert.equal((await sendExpiryReminders()).sent, 1); await notify.flush();
  assert.equal(sent[0].to, 'sp-vvvvv-vvvvv@x.com');

  await WebsiteSettings.updateOne({ singleton: 'main' }, { expiryReminderDays: 0 });
  const wes = await person('SP-WWWWW-WWWWW', 'Wes Off', ['Wi'], { status: 'active', startDate: new Date(now - 87 * day), endDate: new Date(now + 3 * day) });
  assert.equal((await sendExpiryReminders()).sent, 0); assert.equal((await Membership.findById(wes.membership._id)).expiryReminderSentAt, undefined);
});
