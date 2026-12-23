process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'y'.repeat(40);
process.env.PUBLIC_SITE_URL = 'http://localhost:5173';
const DB = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/saintpets_admin_' + Date.now();

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const app = require('../app');
const { setStripeClient } = require('../services/stripeClient');
const { expireOverdueMemberships } = require('../services/membershipService');
const m = (n) => require(`../models/${n}`);
const [Admin, Member, Pet, Membership, MembershipPlan, Payment, Discount, WebsiteSettings, AuditLog] =
  ['Admin', 'Member', 'Pet', 'Membership', 'MembershipPlan', 'Payment', 'Discount', 'WebsiteSettings', 'AuditLog'].map(m);

let server, api, cookie = '', dbUp = false;
const day = 86400000; const now = Date.now();
const D = {}; // seeded docs
const stripeCalls = []; let stripeFails = false;

const call = (method, path, body) => fetch(api + path, { method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: body ? JSON.stringify(body) : undefined });
const get = async (path) => (await call('GET', path)).json();
const t = (name, fn) => test(name, async (c) => { if (!dbUp) return c.skip('no database'); await fn(c); });

async function person(name, memberId, city, state, petNames, extra = {}) {
  const member = await Member.create({ memberId, fullName: name, email: `${memberId.toLowerCase()}@x.com`, phone: '619-555-0100', address: { city, state, zip: '92101' }, status: 'active', ...extra });
  const pets = await Pet.insertMany(petNames.map(([n, type]) => ({ member: member._id, name: n, animalType: type })));
  return { member, pets };
}
async function ms(member, pets, plan, o) {
  return Membership.create({ member: member._id, plan: plan._id, pets: pets.map((p) => p._id), durationMonths: plan.durationMonths, billingModel: 'upfront', ...o });
}

test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; }
  await Promise.all(Object.values(mongoose.models).map((x) => x.init()));
  server = app.listen(0); api = `http://127.0.0.1:${server.address().port}/api`;
  setStripeClient({ subscriptions: { cancel: async (id) => { stripeCalls.push(id); if (stripeFails) throw new Error('stripe down'); return {}; } } });

  await Admin.create({ email: 'owner@saintpets.test', passwordHash: await bcrypt.hash('correct-horse-battery', 10) });
  const plans = {};
  for (const mo of [3, 6, 12]) plans[mo] = await MembershipPlan.create({ key: `${mo}-month`, name: `${mo}-Month Membership`, durationMonths: mo, monthlyPriceCents: 3999 });
  const disc = { name: 'Multi-pet', enabled: true, type: 'percent', value: 10, minPets: 2 };

  const A = await person('Alice Active', 'SP-AAAAA-AAAAA', 'San Diego', 'CA', [['Rex', 'Dog'], ['Mia', 'Cat']]);
  D.aMs = await ms(A.member, A.pets, plans[3], { status: 'active', startDate: new Date(now - 30 * day), endDate: new Date(now + 60 * day), pricing: { petCount: 2, discountMonthlyCents: 400, discount: disc } });
  await Payment.create({ member: A.member._id, membership: D.aMs._id, amountCents: 22794, status: 'succeeded', paidAt: new Date(now - 30 * day), stripePaymentIntentId: 'pi_alice', createdAt: new Date(now - 30 * day) });

  const B = await person('Bob Expired', 'SP-BBBBB-BBBBB', 'Los Angeles', 'CA', [['Buddy', 'Dog']]);
  D.bMs = await ms(B.member, B.pets, plans[3], { status: 'active', startDate: new Date(now - 100 * day), endDate: new Date(now - 5 * day) });
  await Payment.create({ member: B.member._id, membership: D.bMs._id, amountCents: 11997, status: 'succeeded', paidAt: new Date(now - 100 * day), stripePaymentIntentId: 'pi_bob', createdAt: new Date(now - 100 * day) });

  const C = await person('Cara Pending', 'SP-CCCCC-CCCCC', 'San Diego', 'CA', [['Coco', 'Dog']], { status: 'pending' });
  D.cMs = await ms(C.member, C.pets, plans[6], { status: 'pending' });
  await Payment.create({ member: C.member._id, membership: D.cMs._id, amountCents: 23994, status: 'pending', stripeCheckoutSessionId: 'cs_test_cara' });

  const Dn = await person('Dan Refunded', 'SP-DDDDD-DDDDD', 'Austin', 'TX', [['Dash', 'Dog']], { status: 'inactive' });
  D.dMs = await ms(Dn.member, Dn.pets, plans[3], { status: 'refunded', startDate: new Date(now - 10 * day), endDate: new Date(now + 80 * day) });
  await Payment.create({ member: Dn.member._id, membership: D.dMs._id, amountCents: 11997, refundedCents: 11997, status: 'refunded', stripePaymentIntentId: 'pi_dan' });

  const E = await person('Eve Monthly', 'SP-EEEEE-EEEEE', 'San Diego', 'CA', [['Echo', 'Cat']]);
  D.eMs = await ms(E.member, E.pets, plans[6], { status: 'active', billingModel: 'monthly', stripeSubscriptionId: 'sub_eve', startDate: new Date(now - 160 * day), endDate: new Date(now + 20 * day) });
  await Payment.create({ member: E.member._id, membership: D.eMs._id, amountCents: 3999, status: 'succeeded', stripeInvoiceId: 'in_e1' });
  await Payment.create({ member: E.member._id, membership: D.eMs._id, amountCents: 3999, status: 'succeeded', kind: 'recurring', stripeInvoiceId: 'in_e2' });
  await Payment.create({ member: E.member._id, membership: D.eMs._id, amountCents: 3999, refundedCents: 1000, status: 'partially_refunded', kind: 'recurring', stripeInvoiceId: 'in_e3' });

  await person('=HYPERLINK("http://evil.test")', 'SP-FFFFF-FFFFF', 'Reno', 'NV', []);
  D.ids = { A: A.member.id, B: B.member.id, C: C.member.id, E: E.member.id, petRex: A.pets[0].id, petEcho: E.pets[0].id, petDash: Dn.pets[0].id, petCoco: C.pets[0].id };
  await Discount.create(disc);
});
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); } });

t('all admin endpoints reject anonymous requests', async () => {
  for (const p of ['/admin/stats', '/admin/members', '/admin/members/export', `/admin/members/${D.ids.A}`, '/admin/pets', '/admin/memberships', '/admin/payments', '/admin/qr', '/admin/qr/info', '/admin/audit', '/admin/discounts/applied']) {
    assert.equal((await call('GET', p)).status, 401, p);
  }
  assert.equal((await call('PATCH', `/admin/memberships/${D.aMs.id}`, { status: 'cancelled', reason: 'testing' })).status, 401);
  assert.equal((await call('DELETE', `/admin/pets/${D.ids.petDash}`)).status, 401);
});

t('login works and yields an httpOnly cookie', async () => {
  const r = await call('POST', '/admin/auth/login', { email: 'owner@saintpets.test', password: 'correct-horse-battery' });
  assert.equal(r.status, 200);
  const sc = r.headers.getSetCookie()[0];
  assert.match(sc, /HttpOnly/i);
  cookie = sc.split(';')[0];
});

t('dashboard statistics are exact', async () => {
  const s = await get('/admin/stats');
  assert.deepEqual(s.totals, { members: 6, activeMemberships: 2, expiredMemberships: 1, pendingMemberships: 1, pets: 6, successfulPayments: 5, revenueCents: 22794 + 11997 + 3999 * 3 - 1000, refundedCents: 1000 + 11997, openRequests: 0 });
  assert.equal(s.target.confirmed, 2); assert.equal(s.target.target, 500); assert.equal(s.target.remaining, 498);
  assert.equal(s.recentRegistrations.length, 6); assert.equal(s.recentPayments.length, 7); // all seeded payments (the panel shows up to 8)
  const bob = s.recentRegistrations.find((r) => r.fullName === 'Bob Expired');
  assert.equal(bob.status, 'expired'); // active in the database but past its end date
});

t('member search: by name, Member ID, pet name, location; with paging and sorting', async () => {
  const names = async (qs) => (await get(`/admin/members?${qs}`)).items.map((i) => i.fullName);
  assert.deepEqual(await names('q=alice'), ['Alice Active']);
  assert.deepEqual(await names('q=SP-BBBBB'), ['Bob Expired']);
  assert.deepEqual(await names('q=buddy'), ['Bob Expired']);        // pet name
  assert.deepEqual((await names('city=san%20diego')).sort(), ['Alice Active', 'Cara Pending', 'Eve Monthly']);
  assert.deepEqual(await names('state=tx'), ['Dan Refunded']);
  assert.deepEqual(await names('status=expired'), ['Bob Expired']);
  assert.deepEqual((await names('status=active')).sort(), ['Alice Active', 'Eve Monthly']);
  assert.deepEqual(await names('q=.*'), []);                          // regex input is escaped, not executed
  const p1 = await get('/admin/members?limit=4&sort=fullName');
  assert.equal(p1.total, 6); assert.equal(p1.pages, 2); assert.equal(p1.items.length, 4);
  assert.equal((await get('/admin/members?limit=4&page=2&sort=fullName')).items.length, 2);
  const alice = (await get('/admin/members?q=alice')).items[0];
  assert.deepEqual(alice.pets.map((p) => p.name), ['Rex', 'Mia']);
  assert.equal(alice.membership.plan, '3-Month Membership'); assert.equal(alice.membership.status, 'active');
  assert.equal((await call('GET', '/admin/members?limit=9999')).status, 422);
});

t('member detail returns pets, membership history and payments; edits are validated and audited', async () => {
  const d = await get(`/admin/members/${D.ids.E}`);
  assert.equal(d.pets.length, 1); assert.equal(d.memberships.length, 1); assert.equal(d.payments.length, 3);
  const up = await call('PUT', `/admin/members/${D.ids.E}`, { phone: '858-555-0199', address: { city: 'La Jolla' }, adminNotes: 'Prefers text' });
  assert.equal(up.status, 200);
  const after = await up.json();
  assert.equal(after.address.city, 'La Jolla'); assert.equal(after.address.zip, '92101'); // untouched fields survive
  const log = await AuditLog.findOne({ action: 'member.update', entityId: D.ids.E });
  assert.equal(log.before.phone, '619-555-0100'); assert.equal(log.after.phone, '858-555-0199');
  assert.equal((await call('PUT', `/admin/members/${D.ids.E}`, { memberId: 'SP-HACKS-HACKS' })).status, 422); // can't edit protected fields
  assert.equal((await call('PUT', `/admin/members/${D.ids.E}`, { email: 'bob@x.com'.replace('bob', 'sp-bbbbb-bbbbb') })).status, 409); // duplicate email
  assert.equal((await call('GET', '/admin/members/000000000000000000000000')).status, 404);
  assert.equal((await call('GET', '/admin/members/not-an-id')).status, 400);
});

t('membership list: filters, effective status, billing status, upcoming expirations', async () => {
  const list = async (qs) => (await get(`/admin/memberships?${qs}`)).items;
  assert.deepEqual((await list('status=expired')).map((x) => x.member.fullName), ['Bob Expired']);
  const soon = await list('expiringInDays=30');
  assert.deepEqual(soon.map((x) => x.member.fullName), ['Eve Monthly']); // only Eve ends within 30 days
  assert.ok(soon[0].daysLeft >= 19 && soon[0].daysLeft <= 21);
  assert.equal((await list('expiringInDays=90')).length, 2);
  assert.deepEqual((await list('billing=monthly')).map((x) => x.billingStatus), ['Subscription active']);
  assert.equal((await list('plan=6-month')).length, 2);
  assert.equal((await list('q=alice'))[0].discount, 'Multi-pet');
  assert.equal((await list('status=pending'))[0].billingStatus, 'Awaiting payment');
});

t('manual status changes demand a reason, are audited, and keep the member in sync', async () => {
  assert.equal((await call('PATCH', `/admin/memberships/${D.cMs.id}`, { status: 'active' })).status, 422); // no reason
  assert.equal((await call('PATCH', `/admin/memberships/${D.cMs.id}`, { status: 'active', reason: 'ok' })).status, 422); // too short
  assert.equal((await call('PATCH', `/admin/memberships/${D.dMs.id}`, { status: 'active', reason: 'Trying to revive' })).status, 409); // refunded is final

  const r = await call('PATCH', `/admin/memberships/${D.cMs.id}`, { status: 'active', reason: 'Paid by check, verified deposit' });
  assert.equal(r.status, 200);
  const doc = await Membership.findById(D.cMs.id);
  assert.equal(doc.status, 'active'); assert.ok(doc.startDate && doc.endDate);
  assert.equal(Math.round((doc.endDate - doc.startDate) / day / 30), 6);
  assert.equal((await Member.findById(D.ids.C)).status, 'active');
  const log = await AuditLog.findOne({ action: 'membership.status.manual', entityId: D.cMs.id });
  assert.equal(log.after.reason, 'Paid by check, verified deposit'); assert.equal(log.before.status, 'pending');
  assert.equal((await get('/admin/stats')).target.confirmed, 3);

  // reactivating an expired membership needs a future end date
  assert.equal((await call('PATCH', `/admin/memberships/${D.bMs.id}`, { status: 'active', reason: 'Renewal grace' })).status, 409);
  const ext = await call('PATCH', `/admin/memberships/${D.bMs.id}`, { status: 'active', endDate: new Date(now + 30 * day).toISOString(), reason: 'Renewal grace period' });
  assert.equal(ext.status, 200);
  assert.equal((await get('/admin/stats')).target.confirmed, 4);
  assert.equal((await Member.findById(D.ids.B)).status, 'active');
});

t('cancelling a monthly membership also cancels the Stripe subscription; a Stripe failure changes nothing', async () => {
  stripeFails = true;
  const bad = await call('PATCH', `/admin/memberships/${D.eMs.id}`, { status: 'cancelled', reason: 'Customer request' });
  assert.equal(bad.status, 502);
  assert.equal((await Membership.findById(D.eMs.id)).status, 'active');
  stripeFails = false;
  const ok = await call('PATCH', `/admin/memberships/${D.eMs.id}`, { status: 'cancelled', reason: 'Customer request' });
  assert.equal(ok.status, 200);
  assert.deepEqual(stripeCalls, ['sub_eve', 'sub_eve']);
  const doc = await Membership.findById(D.eMs.id);
  assert.equal(doc.status, 'cancelled'); assert.equal(doc.renewalStatus, 'cancelled');
  assert.equal((await Member.findById(D.ids.E)).status, 'inactive');
});

t('pets: search, edit, and deletion rules', async () => {
  const q = async (s) => (await get(`/admin/pets?q=${s}`)).items.map((p) => p.name);
  assert.deepEqual(await q('rex'), ['Rex']);
  assert.deepEqual((await q('alice')).sort(), ['Mia', 'Rex']);       // by owner name
  const rex = (await get('/admin/pets?q=rex')).items[0];
  assert.equal(rex.member.fullName, 'Alice Active'); assert.equal(rex.memberships[0].status, 'active');
  const up = await call('PUT', `/admin/pets/${D.ids.petRex}`, { breed: 'Labrador', age: '4' });
  assert.equal((await up.json()).breed, 'Labrador');
  assert.equal((await call('PUT', `/admin/pets/${D.ids.petRex}`, { member: D.ids.B })).status, 422); // can't reassign owner
  assert.equal((await call('DELETE', `/admin/pets/${D.ids.petRex}`)).status, 409); // in an active membership
  const del = await call('DELETE', `/admin/pets/${D.ids.petDash}`); // refunded membership only
  assert.equal(del.status, 200);
  assert.equal(await Pet.countDocuments({ _id: D.ids.petDash }), 0);
  assert.equal((await Membership.findById(D.dMs.id)).pets.length, 0);
  assert.ok(await AuditLog.findOne({ action: 'pet.delete' }));
});

t('payments: filters, search by customer and Stripe reference, date range, totals', async () => {
  const list = async (qs) => get(`/admin/payments?${qs}`);
  assert.equal((await list('')).total, 7);
  assert.equal((await list('status=succeeded')).total, 4);
  assert.equal((await list('status=refunded')).items[0].member.fullName, 'Dan Refunded');
  assert.equal((await list('kind=recurring')).total, 2);
  assert.deepEqual((await list('q=alice')).items.map((p) => p.reference), ['pi_alice']);
  assert.equal((await list('q=pi_bob')).items[0].member.memberId, 'SP-BBBBB-BBBBB');
  assert.equal((await list('q=SP-EEEEE')).total, 3);
  const from = new Date(now - 40 * day).toISOString().slice(0, 10);
  const to = new Date(now - 20 * day).toISOString().slice(0, 10);
  assert.deepEqual((await list(`from=${from}&to=${to}`)).items.map((p) => p.reference), ['pi_alice']);
  const all = await list('');
  assert.equal(all.summary.succeeded.cents, 22794 + 11997 + 3999 * 2); assert.equal(all.summary.pending.count, 1);
  const row = all.items[0]; for (const k of ['id', 'member', 'amountCents', 'date', 'method', 'reference', 'status']) assert.ok(k in row, k);
});

t('CSV export: correct columns, honours filters, neutralises formula injection, is audited', async () => {
  const r = await call('GET', '/admin/members/export');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/csv/); assert.match(r.headers.get('content-disposition'), /attachment; filename="saint-pets-members-\d{4}-\d{2}-\d{2}\.csv"/);
  const text = (await r.text()).replace(/^\uFEFF/, ''); const lines = text.trim().split('\r\n');
  assert.equal(lines[0], 'Member ID,Owner name,Email,Phone,City,State,ZIP,Pets,Plan,Membership status,Membership ends,Registered');
  assert.equal(lines.length, 7);
  assert.ok(lines.some((l) => l.startsWith('SP-AAAAA-AAAAA,Alice Active,') && l.includes('Rex; Mia')));
  assert.ok(!text.includes(',=HYPERLINK') && text.includes(`'=HYPERLINK`), 'formula must be neutralised');
  const f = (await (await call('GET', '/admin/members/export?state=TX')).text()).trim().split('\r\n');
  assert.equal(f.length, 2);
  assert.ok(await AuditLog.findOne({ action: 'members.export' }));
});

t('discounts: enabling one disables the others; applied-discount report', async () => {
  const created = await (await call('POST', '/admin/discounts', { name: 'Spring', enabled: true, type: 'fixed', value: 300, minPets: 2, appliesTo: 'all_pets' })).json();
  const all = await get('/admin/discounts');
  assert.equal(all.filter((d) => d.enabled).length, 1); assert.equal(all.find((d) => d.enabled).name, 'Spring');
  assert.equal((await call('POST', '/admin/discounts', { name: 'Bad', enabled: true, type: 'percent', value: 150, minPets: 2, appliesTo: 'all_pets' })).status, 422);
  await call('PUT', `/admin/discounts/${created._id}`, { enabled: false });
  assert.equal((await get('/admin/discounts')).filter((d) => d.enabled).length, 0);
  const rep = await get('/admin/discounts/applied');
  assert.equal(rep.summary.memberships, 1); assert.equal(rep.summary.discountPerMonthCents, 400);
  assert.equal(rep.items[0].member.fullName, 'Alice Active'); assert.equal(rep.items[0].discountTermCents, 1200);
});

t('QR code: encodes the real registration URL, warns about localhost, supports PNG and SVG', async () => {
  const info = await get('/admin/qr/info');
  assert.equal(info.url, 'http://localhost:5173/join?src=qr'); assert.match(info.warning, /local address/);

  assert.equal((await call('PUT', '/admin/settings', { siteUrl: 'javascript:alert(1)' })).status, 422);
  assert.equal((await call('PUT', '/admin/settings', { siteUrl: 'https://saintpets.example/' })).status, 200);
  const live = await get('/admin/qr/info');
  assert.equal(live.url, 'https://saintpets.example/join?src=qr'); assert.equal(live.warning, null);

  const png = await call('GET', '/admin/qr?format=png&size=800&download=true');
  assert.equal(png.headers.get('content-type'), 'image/png'); assert.match(png.headers.get('content-disposition'), /saint-pets-qr\.png/);
  const img = PNG.sync.read(Buffer.from(await png.arrayBuffer()));
  assert.ok(img.width >= 800);
  const decoded = jsQR(new Uint8ClampedArray(img.data), img.width, img.height);
  assert.equal(decoded.data, 'https://saintpets.example/join?src=qr'); // a phone camera would open the right page

  const svg = await call('GET', '/admin/qr?format=svg');
  assert.match(svg.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(await svg.text(), /<svg[\s\S]*<\/svg>/);
  assert.equal((await call('GET', '/admin/qr?format=gif')).status, 422);
});

t('expiry sweep marks overdue memberships expired, is idempotent, and leaves the counter honest', async () => {
  await Membership.updateOne({ _id: D.bMs.id }, { endDate: new Date(now - day) }); // Bob lapses again
  // Even BEFORE the sweep runs, a lapsed membership is already excluded from the counter.
  const before = (await get('/admin/stats')).target.confirmed;
  assert.equal(before, 2); // Alice + Cara; Bob has lapsed, Eve was cancelled
  const r1 = await (await call('POST', '/admin/memberships/expire-overdue')).json();
  assert.equal(r1.expired, 1);
  assert.equal((await Membership.findById(D.bMs.id)).status, 'expired');
  assert.equal((await Member.findById(D.ids.B)).status, 'inactive');
  assert.equal((await expireOverdueMemberships()).expired, 0);
  assert.equal((await get('/admin/stats')).target.confirmed, before); // sweep changes stored status, never the honest count
});

t('settings: target and billing are admin-editable; checkout cannot open without a billing model', async () => {
  assert.equal((await call('PUT', '/admin/settings', { liveCheckoutEnabled: true })).status, 409);
  assert.equal((await call('PUT', '/admin/settings', { membershipTarget: 750, billingModel: 'monthly', liveCheckoutEnabled: true, supportPhone: '(619) 555-0100' })).status, 200);
  const pub = await (await fetch(api + '/public/settings')).json();
  assert.equal(pub.checkoutOpen, true); assert.equal(pub.supportPhone, '(619) 555-0100');
  assert.equal((await (await fetch(api + '/public/member-count')).json()).target, 750);
  assert.equal(JSON.stringify(pub).includes('passwordHash'), false);
});

t('password change: verifies the current password, enforces length, takes effect', async () => {
  assert.equal((await call('PUT', '/admin/auth/password', { currentPassword: 'wrong-password-123', newPassword: 'a-brand-new-password' })).status, 403);
  assert.equal((await call('PUT', '/admin/auth/password', { currentPassword: 'correct-horse-battery', newPassword: 'short' })).status, 422);
  assert.equal((await call('PUT', '/admin/auth/password', { currentPassword: 'correct-horse-battery', newPassword: 'a-brand-new-password' })).status, 200);
  const old = await fetch(api + '/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'owner@saintpets.test', password: 'correct-horse-battery' }) });
  assert.equal(old.status, 401);
  const fresh = await fetch(api + '/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'owner@saintpets.test', password: 'a-brand-new-password' }) });
  assert.equal(fresh.status, 200);
});

t('audit log lists sensitive actions with the acting admin', async () => {
  const a = await get('/admin/audit?limit=100');
  const actions = new Set(a.items.map((i) => i.action));
  for (const x of ['admin.login', 'member.update', 'membership.status.manual', 'pet.delete', 'members.export', 'settings.update', 'discount.create', 'admin.password.change']) assert.ok(actions.has(x), x);
  assert.equal(a.items[0].admin, 'owner@saintpets.test');
  assert.ok((await get('/admin/audit?action=pet')).items.every((i) => i.action.startsWith('pet')));
});

t('counter respects the configured counting mode (unique owners vs paid memberships)', async () => {
  const plan = await MembershipPlan.findOne({ key: '3-month' });
  const alice = await Member.findOne({ memberId: 'SP-AAAAA-AAAAA' });
  await Membership.create({ member: alice._id, plan: plan._id, durationMonths: 3, billingModel: 'upfront', status: 'active', startDate: new Date(), endDate: new Date(now + 40 * day) });
  const count = async () => (await (await fetch(api + '/public/member-count')).json()).confirmed;
  await call('PUT', '/admin/settings', { countMode: 'unique_owners' });
  const owners = await count();
  await call('PUT', '/admin/settings', { countMode: 'paid_memberships' });
  assert.equal(await count(), owners + 1); // Alice now has two paid memberships
  assert.equal((await get('/admin/stats')).target.confirmed, owners + 1);
  await call('PUT', '/admin/settings', { countMode: 'unique_owners' });
  assert.equal(await count(), owners);
});
