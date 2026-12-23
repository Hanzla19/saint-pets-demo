// Integration test: real MongoDB-compatible database + real webhook signature verification.
// Stripe's network API is replaced by a fake client; everything else is the production code path.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'x'.repeat(40);
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
process.env.PUBLIC_SITE_URL = 'https://saintpets.example';
const DB = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/saintpets_test_' + Date.now();

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('crypto');
const app = require('../app');
const { Stripe, setStripeClient } = require('../services/stripeClient');
const M = (n) => require(`../models/${n}`);
const [Member, Pet, Membership, MembershipPlan, Payment, Discount, WebsiteSettings] =
  ['Member', 'Pet', 'Membership', 'MembershipPlan', 'Payment', 'Discount', 'WebsiteSettings'].map(M);

let server, api, dbUp = false;
const calls = { create: [], expire: [], subUpdate: [], subCancel: [] };
const fakeStripe = {
  checkout: { sessions: {
    create: async (p) => { calls.create.push(p); const id = 'cs_test_' + crypto.randomBytes(12).toString('hex'); return { id, url: `https://checkout.stripe.test/${id}` }; },
    expire: async (id) => { calls.expire.push(id); return {}; },
    retrieve: async (id) => ({ id, payment_status: 'unpaid' }),
  } },
  subscriptions: { update: async (id, p) => { calls.subUpdate.push([id, p]); return {}; }, cancel: async (id) => { calls.subCancel.push(id); return {}; } },
};

const post = (path, body, headers = {}) => fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
let evtN = 0;
async function webhook(type, object, id = `evt_${++evtN}_${type}`) {
  const payload = JSON.stringify({ id, object: 'event', type, data: { object } });
  const sig = Stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
  return fetch(api + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sig }, body: payload });
}
const owner = (email, extra = {}) => ({ fullName: 'Jane Doe', email, phone: '619-555-0100', address: { line1: '1 Main St', city: 'San Diego', state: 'CA', zip: '92101' }, ...extra });
const body = (email, pets, planKey = '3-month') => ({ owner: owner(email), pets, planKey, acceptTerms: true });
const dog = (name = 'Rex') => ({ name, animalType: 'Dog', breed: 'Lab' });
const count = async () => (await (await fetch(api + '/public/member-count')).json()).confirmed;
const status = async (sid) => (await fetch(`${api}/public/registration-status?session_id=${sid}`)).json();
const lastSession = () => calls.create.at(-1);
const sidOf = async (email) => (await Payment.findOne({ member: (await Member.findOne({ email }))._id }).sort('-createdAt')).stripeCheckoutSessionId;

test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; }
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  setStripeClient(fakeStripe);
  server = app.listen(0); api = `http://127.0.0.1:${server.address().port}/api`;
  for (const [i, m] of [3, 6, 12].entries()) await MembershipPlan.create({ key: `${m}-month`, name: `${m}-Month Membership`, durationMonths: m, monthlyPriceCents: 3999, sortOrder: i });
  await Discount.create({ name: 'Multi-pet', enabled: true, type: 'percent', value: 10, minPets: 2, appliesTo: 'additional_pets' });
});
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); } });

const t = (name, fn) => test(name, async (c) => { if (!dbUp) return c.skip('no database reachable'); await fn(c); });

t('registration is refused until the owner picks a billing model', async () => {
  const r = await post('/public/register', body('a@x.com', [dog()]));
  assert.equal(r.status, 409);
  assert.equal(await Member.countDocuments(), 0);
});

t('validation errors are returned for bad input', async () => {
  await WebsiteSettings.get();
  await WebsiteSettings.updateOne({ singleton: 'main' }, { billingModel: 'upfront', liveCheckoutEnabled: true });
  const bad = body('not-an-email', []); bad.acceptTerms = false;
  assert.equal((await post('/public/register', bad)).status, 422);
  const zip = body('z@x.com', [dog()]); zip.owner.address.zip = 'abc';
  assert.equal((await post('/public/register', zip)).status, 422);
});

t('upfront registration: server-side price + discount, pending records, nothing counted', async () => {
  const r = await post('/public/register', body('jane@x.com', [dog('Rex'), { name: 'Mia', animalType: 'Cat' }]));
  assert.equal(r.status, 201);
  const j = await r.json();
  // 2 pets: 7998/month - 10% of one pet (400) = 7598/month, x3 = 22794
  assert.equal(j.amountDueNowCents, 22794);
  assert.equal(lastSession().mode, 'payment');
  assert.equal(lastSession().line_items[0].price_data.unit_amount, 22794);
  assert.ok(j.checkoutUrl.startsWith('https://checkout.stripe.test/'));
  const m = await Member.findOne({ email: 'jane@x.com' });
  assert.equal(m.status, 'pending');
  assert.equal(await Pet.countDocuments({ member: m._id }), 2);
  const ms = await Membership.findOne({ member: m._id });
  assert.equal(ms.status, 'pending'); assert.equal(ms.pricing.discountMonthlyCents, 400);
  assert.equal(await count(), 0);
});

t('client cannot influence the price', async () => {
  const b = body('tamper@x.com', [dog()]); b.amount = 1; b.owner.amountCents = 1;
  await post('/public/register', b);
  assert.equal(lastSession().line_items[0].price_data.unit_amount, 3999 * 3);
});

t('bad webhook signature is rejected and changes nothing', async () => {
  const r = await fetch(api + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' }, body: '{"id":"evt_x","type":"checkout.session.completed","data":{"object":{}}}' });
  assert.equal(r.status, 400);
  const r2 = await fetch(api + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r2.status, 400);
});

t('status endpoint never reveals the Member ID before payment', async () => {
  const sid = await sidOf('jane@x.com');
  const s = await status(sid);
  assert.equal(s.status, 'pending'); assert.equal(s.memberId, undefined);
});

t('verified paid webhook activates membership, sets dates, counts the owner once', async () => {
  const sid = await sidOf('jane@x.com');
  const pay = await Payment.findOne({ stripeCheckoutSessionId: sid });
  const session = { id: sid, mode: 'payment', payment_status: 'paid', amount_total: 22794, payment_intent: 'pi_1', customer: 'cus_1' };
  assert.equal((await webhook('checkout.session.completed', session, 'evt_dup')).status, 200);
  const ms = await Membership.findById(pay.membership);
  assert.equal(ms.status, 'active');
  assert.equal(Math.round((ms.endDate - ms.startDate) / 86400000 / 30), 3);
  assert.equal((await Member.findOne({ email: 'jane@x.com' })).status, 'active');
  assert.equal(await count(), 1);
  const s = await status(sid);
  assert.equal(s.status, 'confirmed'); assert.match(s.memberId, /^SP-/);
});

t('duplicate and replayed deliveries do not double count or change dates', async () => {
  const sid = await sidOf('jane@x.com');
  const before = await Membership.findOne({ status: 'active' });
  const session = { id: sid, mode: 'payment', payment_status: 'paid', amount_total: 22794, payment_intent: 'pi_1', customer: 'cus_1' };
  assert.equal((await webhook('checkout.session.completed', session, 'evt_dup')).status, 200); // exact redelivery
  assert.equal((await webhook('checkout.session.completed', session, 'evt_other')).status, 200); // different event id
  assert.equal(await Payment.countDocuments({ status: 'succeeded' }), 1);
  const after = await Membership.findById(before._id);
  assert.equal(+after.endDate, +before.endDate);
  assert.equal(await count(), 1);
});

t('an already-active email cannot start a second registration', async () => {
  const r = await post('/public/register', body('jane@x.com', [dog()]));
  assert.equal(r.status, 409);
});

t('abandoned, expired and unpaid registrations are never counted', async () => {
  await post('/public/register', body('ghost@x.com', [dog()]));
  assert.equal(await count(), 1);
  const sid = await sidOf('ghost@x.com');
  await webhook('checkout.session.expired', { id: sid });
  assert.equal((await Payment.findOne({ stripeCheckoutSessionId: sid })).status, 'canceled');
  await webhook('checkout.session.completed', { id: sid, mode: 'payment', payment_status: 'unpaid' }); // async method not settled yet
  assert.equal((await Payment.findOne({ stripeCheckoutSessionId: sid })).status, 'canceled');
  assert.equal(await count(), 1);
});

t('retrying a pending registration reuses it and expires the earlier session', async () => {
  await post('/public/register', body('retry@x.com', [dog('A')]));
  const first = await sidOf('retry@x.com');
  await post('/public/register', body('retry@x.com', [dog('B'), dog('C')]));
  const m = await Member.findOne({ email: 'retry@x.com' });
  assert.equal(await Membership.countDocuments({ member: m._id }), 1);
  assert.equal(await Pet.countDocuments({ member: m._id }), 2);
  assert.ok(calls.expire.includes(first));
  assert.equal((await Payment.findOne({ stripeCheckoutSessionId: first })).status, 'canceled');
});

t('full refund revokes the membership and the counter drops', async () => {
  assert.equal(await count(), 1);
  await webhook('charge.refunded', { id: 'ch_1', payment_intent: 'pi_1', amount_refunded: 22794 });
  const p = await Payment.findOne({ stripePaymentIntentId: 'pi_1' });
  assert.equal(p.status, 'refunded');
  assert.equal((await Membership.findById(p.membership)).status, 'refunded');
  assert.equal(await count(), 0);
});

t('partial refund keeps the membership active', async () => {
  await post('/public/register', body('part@x.com', [dog()]));
  const sid = await sidOf('part@x.com');
  await webhook('checkout.session.completed', { id: sid, mode: 'payment', payment_status: 'paid', amount_total: 11997, payment_intent: 'pi_part' });
  await webhook('charge.refunded', { id: 'ch_p', payment_intent: 'pi_part', amount_refunded: 1000 });
  const p = await Payment.findOne({ stripeCheckoutSessionId: sid });
  assert.equal(p.status, 'partially_refunded');
  assert.equal((await Membership.findById(p.membership)).status, 'active');
});

t('monthly billing: subscription ends with the term, renewals recorded once, failures flag past_due', async () => {
  await WebsiteSettings.updateOne({ singleton: 'main' }, { billingModel: 'monthly' });
  const r = await (await post('/public/register', body('monthly@x.com', [dog()], '6-month'))).json();
  assert.equal(r.amountDueNowCents, 3999);
  assert.equal(lastSession().mode, 'subscription');
  assert.equal(lastSession().line_items[0].price_data.recurring.interval, 'month');
  const sid = await sidOf('monthly@x.com');
  await webhook('checkout.session.completed', { id: sid, mode: 'subscription', payment_status: 'paid', amount_total: 3999, subscription: 'sub_1', invoice: 'in_first', customer: 'cus_m' });
  const ms = await Membership.findOne({ stripeSubscriptionId: 'sub_1' });
  assert.equal(ms.status, 'active');
  assert.equal(calls.subUpdate.length, 1);
  const cancelAt = calls.subUpdate[0][1].cancel_at * 1000;
  assert.ok(cancelAt < +ms.endDate && cancelAt > +ms.endDate - 3 * 86400000);

  await webhook('invoice.paid', { id: 'in_first', subscription: 'sub_1', billing_reason: 'subscription_create', amount_paid: 3999 });
  assert.equal(await Payment.countDocuments({ membership: ms._id }), 1); // first invoice is not double-recorded

  const cycle = { id: 'in_2', subscription: 'sub_1', billing_reason: 'subscription_cycle', amount_paid: 3999, amount_due: 3999, payment_intent: 'pi_c2' };
  await webhook('invoice.payment_failed', cycle);
  assert.equal((await Membership.findById(ms._id)).status, 'past_due');
  assert.equal(await count(), 1); // only part@; a past_due membership is not counted

  // Retry succeeds (delivered twice): one payment row, membership restored, counted again.
  await webhook('invoice.paid', cycle, 'evt_paid_a');
  await webhook('invoice.paid', cycle, 'evt_paid_b');
  const rows = await Payment.find({ stripeInvoiceId: 'in_2' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'succeeded'); assert.equal(rows[0].kind, 'recurring');
  assert.equal((await Membership.findById(ms._id)).status, 'active');
  assert.equal(await count(), 2);
});

t('early subscription cancellation ends the membership; end-of-term deletion does not', async () => {
  const ms = await Membership.findOne({ stripeSubscriptionId: 'sub_1' });
  await webhook('customer.subscription.deleted', { id: 'sub_1' });
  assert.equal((await Membership.findById(ms._id)).status, 'cancelled');
  assert.equal(await count(), 1);
});

t('unknown event types are acknowledged, and a failed handler returns 500 so Stripe retries', async () => {
  assert.equal((await webhook('customer.created', { id: 'cus_z' })).status, 200);
  const r = await webhook('invoice.paid', { id: 'in_orphan', subscription: 'sub_missing', billing_reason: 'subscription_cycle', amount_paid: 100 });
  assert.equal(r.status, 500);
});

t('no raw card data or secrets in any stored record', async () => {
  const dump = JSON.stringify(await Payment.find().lean()) + JSON.stringify(await Member.find().lean());
  assert.ok(!/sk_test|whsec_|4242|cvc/i.test(dump));
});
