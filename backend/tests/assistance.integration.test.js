process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'z'.repeat(40);
process.env.ASSISTANCE_RATE_LIMIT = '1000';
const os = require('os'); const fs = require('fs'); const path = require('path');
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-uploads-'));
const DB = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/saintpets_assist_' + Date.now();

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const app = require('../app');
const email = require('../services/email');
const notify = require('../services/notifications');
const m = (n) => require(`../models/${n}`);
const [Admin, Member, Pet, Membership, MembershipPlan, AssistanceRequest, UploadedDocument, WebsiteSettings, AuditLog] =
  ['Admin', 'Member', 'Pet', 'Membership', 'MembershipPlan', 'AssistanceRequest', 'UploadedDocument', 'WebsiteSettings', 'AuditLog'].map(m);

let server, api, cookie = '', dbUp = false; const day = 86400000; const now = Date.now();
const sent = [];
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
const PDF = Buffer.from('%PDF-1.4\n' + 'x'.repeat(60));
const HEIC = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(32)]);
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 3)]);
const TXT = Buffer.from('<script>alert(1)</script> not an image at all');

const good = (o = {}) => ({ memberId: 'SP-AAAAA-AAAAA', ownerName: 'Alice Active', petName: 'Rex', clinicName: 'Happy Paws Vet', clinicAddress: '12 Main St, San Diego, CA', clinicPhone: '619-555-0123', billAmount: '125.50', description: 'Cut on paw', ...o });
async function submit(fields = good(), files = [{ field: 'bills', name: 'bill.jpg', buf: PNG, type: 'image/jpeg' }]) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  for (const f of files) fd.append(f.field, new Blob([f.buf], { type: f.type || 'application/octet-stream' }), f.name);
  const r = await fetch(api + '/public/assistance', { method: 'POST', body: fd });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const call = (method, p, body) => fetch(api + p, { method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: body ? JSON.stringify(body) : undefined });
const get = async (p) => (await call('GET', p)).json();
const t = (name, fn) => test(name, async (c) => { if (!dbUp) return c.skip('no database'); await fn(c); });
const filesOnDisk = () => fs.readdirSync(process.env.UPLOAD_DIR);
const lastRequestId = async () => (await AssistanceRequest.findOne().sort('-createdAt')).id;

test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; }
  await Promise.all(Object.values(mongoose.models).map((x) => x.init()));
  server = app.listen(0); api = `http://127.0.0.1:${server.address().port}/api`;
  email.setTransport({ sendMail: async (msg) => { sent.push(msg); return {}; } });
  await Admin.create({ email: 'owner@saintpets.test', passwordHash: await bcrypt.hash('correct-horse-battery', 10) });
  await WebsiteSettings.get();
  await WebsiteSettings.updateOne({ singleton: 'main' }, { supportEmail: 'help@saintpets.test', notifyEmail: 'alerts@saintpets.test', supportPhone: '(619) 555-0100', reuseWaitDays: 30 });
  const plan = await MembershipPlan.create({ key: '3-month', name: '3-Month Membership', durationMonths: 3, monthlyPriceCents: 3999 });
  const mk = async (id, name, petNames, msOpts) => {
    const member = await Member.create({ memberId: id, fullName: name, email: `${id.toLowerCase()}@x.com`, phone: '619-555-0100', address: { city: 'San Diego', state: 'CA', zip: '92101' }, status: 'active' });
    const pets = await Pet.insertMany(petNames.map((n) => ({ member: member._id, name: n, animalType: 'Dog' })));
    const ms = await Membership.create({ member: member._id, plan: plan._id, pets: pets.map((p) => p._id), durationMonths: 3, billingModel: 'upfront', ...msOpts });
    return { member, pets, ms };
  };
  await mk('SP-AAAAA-AAAAA', 'Alice Active', ['Rex', 'Mia'], { status: 'active', startDate: new Date(now - 30 * day), endDate: new Date(now + 60 * day) });
  await mk('SP-ZZZZZ-ZZZZZ', 'Zed Expired', ['Old'], { status: 'expired', startDate: new Date(now - 200 * day), endDate: new Date(now - 20 * day) });
  await mk('SP-BBBBB-BBBBB', 'Bob Other', ['Buddy'], { status: 'active', startDate: new Date(now - 30 * day), endDate: new Date(now + 60 * day) });
});
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } });

t('a valid request is stored, verified by real file content, and acknowledged by email', async () => {
  sent.length = 0;
  const r = await submit(good({ clinicName: 'Happy <b>Paws</b> "Vet" <script>alert(1)</script>' }), [
    { field: 'bills', name: '../../etc/bill photo.jpg', buf: PNG, type: 'image/jpeg' },   // PNG bytes mislabelled as JPEG, with a traversal-style name
    { field: 'bills', name: 'page2.pdf', buf: PDF, type: 'application/pdf' },
    { field: 'documents', name: 'notes.heic', buf: HEIC, type: 'image/heic' },
  ]);
  assert.equal(r.status, 201); assert.match(r.body.requestNumber, /^SR-[A-HJKMNP-Z2-9]{6}$/);
  const doc = await AssistanceRequest.findOne({ requestNumber: r.body.requestNumber });
  assert.equal(doc.status, 'new'); assert.equal(doc.billAmountCents, 12550); assert.equal(doc.history[0].status, 'new'); assert.equal(doc.documents.length, 3);
  const docs = await UploadedDocument.find({ request: doc._id }).sort('createdAt');
  assert.deepEqual(docs.map((d) => d.mimeType), ['image/png', 'application/pdf', 'image/heic']); // trusted the bytes, not the label
  assert.deepEqual(docs.map((d) => d.kind), ['bill', 'bill', 'supporting']);
  for (const d of docs) { assert.match(d.storedName, /^[a-f0-9]{48}\.(png|pdf|heic)$/); assert.ok(fs.existsSync(path.join(process.env.UPLOAD_DIR, d.storedName))); assert.ok(!d.originalName.includes('/') && !d.originalName.includes('..') || !d.originalName.includes('/')); }
  assert.equal(filesOnDisk().length, 3);
  assert.equal((fs.statSync(path.join(process.env.UPLOAD_DIR, docs[0].storedName)).mode & 0o077), 0); // owner-only permissions

  await notify.flush();
  assert.equal(sent.length, 2);
  const toMember = sent.find((s) => s.to.includes('sp-aaaaa-aaaaa@x.com')); const toOwner = sent.find((s) => s.to === 'alerts@saintpets.test');
  assert.ok(toMember && toOwner);
  assert.match(toMember.text, /does not mean the bill has been approved or paid/);
  assert.match(toMember.subject, /SR-/);
  assert.ok(!/has been paid|we paid|payment sent/i.test(toMember.text.replace(/does not mean[^.]*\./, '')), 'must never claim the bill is paid');
  assert.ok(!toOwner.html.includes('<script>') && !toOwner.html.includes('<b>Paws'), 'customer text must be escaped in HTML email');
  assert.match(toOwner.html, /&lt;script&gt;/); assert.match(toOwner.html, new RegExp(`/admin/requests/${doc.id}`));
});

t('identity checks fail identically for every kind of mismatch (nothing about which part was wrong leaks)', async () => {
  const msgs = [];
  for (const f of [good({ memberId: 'SP-KKKKK-KKKKK' }), good({ ownerName: 'Somebody Else' }), good({ petName: 'Buddy' }) /* belongs to Bob */, good({ petName: 'Ghost' })]) {
    const r = await submit(f); assert.equal(r.status, 422, JSON.stringify(f)); msgs.push(r.body.error);
  }
  assert.equal(new Set(msgs).size, 1); assert.match(msgs[0], /couldn.t verify/);
  assert.equal((await submit(good({ memberId: 'not-an-id' }))).status, 422);
  assert.equal((await submit(good({ ownerName: '  alice   ACTIVE ', petName: 'rex' }))).status, 201); // case/spacing tolerant
});

t('an inactive membership cannot submit online', async () => {
  const r = await submit(good({ memberId: 'SP-ZZZZZ-ZZZZZ', ownerName: 'Zed Expired', petName: 'Old' }));
  assert.equal(r.status, 409); assert.match(r.body.error, /isn.t active/);
});

t('files are rejected unless their actual bytes are an allowed type; nothing is stored on failure', async () => {
  const before = filesOnDisk().length; const reqs = await AssistanceRequest.countDocuments();
  const bad = async (files, status, re) => { const r = await submit(good(), files); assert.equal(r.status, status, r.body.error); if (re) assert.match(JSON.stringify(r.body), re); };
  await bad([{ field: 'bills', name: 'bill.jpg', buf: TXT, type: 'image/jpeg' }], 422, /isn.t a supported file/);   // html/script disguised as JPEG
  await bad([{ field: 'bills', name: 'bill.pdf', buf: EXE, type: 'application/pdf' }], 422, /isn.t a supported file/); // executable disguised as PDF
  await bad([], 422, /at least one photo/);
  await bad([{ field: 'documents', name: 'only-extra.pdf', buf: PDF, type: 'application/pdf' }], 422, /at least one photo/); // supporting docs alone aren't a bill
  await bad(Array.from({ length: 7 }, (_, i) => ({ field: 'bills', name: `b${i}.png`, buf: PNG, type: 'image/png' })), 422, /Too many files/);
  await bad([{ field: 'bills', name: 'huge.jpg', buf: Buffer.concat([JPG, Buffer.alloc(9 * 1024 * 1024)]), type: 'image/jpeg' }], 413, /8 MB/);
  await bad([{ field: 'bills', name: 'ok.png', buf: PNG, type: 'image/png' }, { field: 'bills', name: 'evil.jpg', buf: EXE, type: 'image/jpeg' }], 422); // one bad file fails the whole request
  assert.equal(filesOnDisk().length, before); assert.equal(await AssistanceRequest.countDocuments(), reqs);
  assert.equal((await submit(good(), [{ field: 'bills', name: 'a.jpg', buf: JPG, type: 'image/jpeg' }])).status, 201);
  assert.equal((await submit(good(), [{ field: 'bills', name: 'a.pdf', buf: PDF, type: 'application/pdf' }])).status, 201);
});

t('bill amounts: parsed to exact cents, invalid forms rejected, and no price limit is imposed', async () => {
  const amt = async (v) => submit(good({ billAmount: v }));
  assert.equal((await amt('abc')).status, 422); assert.equal((await amt('0')).status, 422); assert.equal((await amt('-5')).status, 422); assert.equal((await amt('12.345')).status, 422); assert.equal((await amt('')).status, 422);
  const cents = async (v, expected) => { const r = await amt(v); assert.equal(r.status, 201, v); assert.equal((await AssistanceRequest.findOne({ requestNumber: r.body.requestNumber })).billAmountCents, expected); };
  await cents('$1,250.50', 125050); await cents('19.99', 1999); await cents('7', 700);
  await cents('25000', 2500000); await cents('99999999.99', 9999999999); // large surgeries: nothing caps the amount
});

t('the configurable reuse-wait rule is enforced from the last approved request, and a rejection frees the membership', async () => {
  await AssistanceRequest.deleteMany({}); await UploadedDocument.deleteMany({});
  await call('POST', '/admin/auth/login', { email: 'owner@saintpets.test', password: 'correct-horse-battery' }).then(async (r) => { cookie = r.headers.getSetCookie()[0].split(';')[0]; });
  const first = await submit(); assert.equal(first.status, 201);
  const id = await lastRequestId();
  assert.equal((await submit()).status, 201); // a merely-submitted request doesn't start the clock
  assert.equal((await call('PATCH', `/admin/assistance/${id}/status`, { status: 'approved', note: 'Verified with clinic' })).status, 200);
  const blocked = await submit(); assert.equal(blocked.status, 409); assert.match(blocked.body.error, /can be used again on/);
  assert.ok(new Date(blocked.body.details.eligibleOn) > new Date(now + 29 * day));
  await AssistanceRequest.updateOne({ _id: id }, { approvedAt: new Date(now - 31 * day) });          // 31 days ago: eligible again
  assert.equal((await submit()).status, 201);
  await AssistanceRequest.updateOne({ _id: id }, { approvedAt: new Date(now - 10 * day) });          // 10 days ago: blocked again...
  assert.equal((await submit()).status, 409);
  await call('PUT', '/admin/settings', { reuseWaitDays: 7 });                                        // ...unless the owner shortens the rule
  assert.equal((await submit()).status, 201);
  await call('PUT', '/admin/settings', { reuseWaitDays: 30 });
  assert.equal((await submit()).status, 409);
  assert.equal((await call('PATCH', `/admin/assistance/${id}/status`, { status: 'rejected', note: 'Duplicate bill' })).status, 200);
  assert.equal((await submit()).status, 201);                                                         // rejected requests don't count as "used"
});

t('admin list: filters, search, counts, and open-request stat', async () => {
  const all = await get('/admin/assistance?limit=100'); assert.ok(all.total >= 5);
  assert.ok(all.counts.new >= 1 && all.counts.rejected === 1 && all.counts.approved === 0); // the only approved one was rejected in the previous test
  const row = all.items[0]; for (const k of ['id', 'requestNumber', 'member', 'pet', 'clinicName', 'billAmountCents', 'status', 'createdAt', 'files']) assert.ok(k in row, k);
  assert.equal((await get('/admin/assistance?status=rejected')).items.length, 1);
  assert.ok((await get('/admin/assistance?q=SR-')).total >= 5);
  assert.ok((await get('/admin/assistance?q=happy')).total >= 5);
  assert.equal((await get('/admin/assistance?q=zzzznothing')).total, 0);
  assert.ok((await get('/admin/assistance?open=true')).items.every((i) => ['new', 'under_review', 'contacting_clinic'].includes(i.status)));
  assert.equal((await get('/admin/stats')).totals.openRequests, (await get('/admin/assistance?open=true&limit=100')).total);
});

t('admin detail shows everything needed, and documents are streamed only to signed-in admins', async () => {
  await AssistanceRequest.deleteMany({}); await UploadedDocument.deleteMany({});
  const r = await submit(good(), [{ field: 'bills', name: 'bill.png', buf: PNG, type: 'image/png' }, { field: 'documents', name: 'doc.pdf', buf: PDF, type: 'application/pdf' }]);
  const id = await lastRequestId();
  const d = await get(`/admin/assistance/${id}`);
  assert.equal(d.requestNumber, r.body.requestNumber); assert.equal(d.member.memberId, 'SP-AAAAA-AAAAA'); assert.equal(d.pet.name, 'Rex');
  assert.deepEqual(d.clinic, { name: 'Happy Paws Vet', address: '12 Main St, San Diego, CA', phone: '619-555-0123' }); assert.equal(d.billAmountCents, 12550);
  assert.equal(d.membership.plan, '3-Month Membership'); assert.equal(d.reuse.eligible, true); assert.equal(d.documents.length, 2);
  assert.equal(JSON.stringify(d).includes('storedName'), false); // server file names are never exposed

  const png = d.documents.find((x) => x.mimeType === 'image/png');
  const anon = await fetch(`${api}/admin/documents/${png.id}`); assert.equal(anon.status, 401);
  const ok = await call('GET', `/admin/documents/${png.id}`);
  assert.equal(ok.status, 200); assert.equal(ok.headers.get('content-type'), 'image/png');
  assert.match(ok.headers.get('content-security-policy'), /sandbox/); assert.equal(ok.headers.get('x-content-type-options'), 'nosniff'); assert.match(ok.headers.get('cache-control'), /no-store/);
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), PNG);
  assert.match((await call('GET', `/admin/documents/${png.id}?download=1`)).headers.get('content-disposition'), /^attachment/);
  assert.equal((await call('GET', '/admin/documents/not-an-id')).status, 400);
  assert.equal((await call('GET', '/admin/documents/000000000000000000000000')).status, 404);
  assert.equal(fs.readdirSync(process.env.UPLOAD_DIR).some((f) => f.endsWith('.png')), true);
  assert.equal((await fetch(`${api}/uploads/${(await UploadedDocument.findById(png.id)).storedName}`)).status, 404); // no public route to the folder
});

t('status workflow: decisions are recorded, members are emailed, rejection needs a reason', async () => {
  const id = await lastRequestId(); sent.length = 0;
  const patch = (b) => call('PATCH', `/admin/assistance/${id}/status`, b);
  assert.equal((await patch({ status: 'rejected' })).status, 422);                    // no reason
  assert.equal((await patch({ status: 'rejected', note: 'x' })).status, 422);         // too short
  assert.equal((await patch({ status: 'bogus' })).status, 422);
  assert.equal((await patch({ status: 'new' })).status, 409);                         // already new
  assert.equal((await patch({ status: 'under_review' })).status, 200);
  assert.equal((await patch({ status: 'contacting_clinic', note: 'Called, left voicemail' })).status, 200);
  assert.equal((await patch({ status: 'approved', note: 'Clinic confirmed total', memberMessage: 'Thanks for your patience, we are on it.' })).status, 200);
  await notify.flush();
  const mails = sent.filter((s) => s.to === 'sp-aaaaa-aaaaa@x.com');
  assert.equal(mails.length, 3); assert.match(mails[0].text, /reviewing your request/); assert.match(mails[1].text, /contacting the veterinary clinic/);
  assert.match(mails[2].text, /has been approved/); assert.match(mails[2].text, /patience/);
  assert.ok(!mails.some((s) => /Called, left voicemail|Clinic confirmed total/.test(s.text)), 'internal notes are never emailed to the member');
  const d = await get(`/admin/assistance/${id}`);
  assert.deepEqual(d.history.map((h) => h.status), ['new', 'under_review', 'contacting_clinic', 'approved']);
  assert.equal(d.history[2].note, 'Called, left voicemail'); assert.equal(d.history[2].by, 'owner@saintpets.test'); assert.ok(d.approvedAt);
  assert.equal((await patch({ status: 'completed', note: 'Bill settled with clinic' })).status, 200);
  const done = await get(`/admin/assistance/${id}`); assert.equal(done.resolution, 'Bill settled with clinic'); assert.ok(done.resolvedAt);
  assert.equal(done.approvedAt, d.approvedAt); // the reuse clock keeps its original start
  assert.equal((await patch({ status: 'rejected', note: 'Mistake, reopening later' })).status, 200);
  assert.equal((await get(`/admin/assistance/${id}`)).approvedAt, undefined);
});

t('internal notes and data corrections are saved with the author and audited', async () => {
  const id = await lastRequestId();
  assert.equal((await call('POST', `/admin/assistance/${id}/notes`, { text: '' })).status, 422);
  assert.equal((await call('POST', `/admin/assistance/${id}/notes`, { text: 'Spoke to Dr. Lee, bill is final' })).status, 201);
  const d = await get(`/admin/assistance/${id}`); assert.equal(d.notes[0].text, 'Spoke to Dr. Lee, bill is final'); assert.equal(d.notes[0].by, 'owner@saintpets.test');
  assert.equal((await call('PUT', `/admin/assistance/${id}`, { billAmountCents: 13000, clinicPhone: '619-555-0999' })).status, 200);
  assert.equal((await call('PUT', `/admin/assistance/${id}`, { status: 'approved' })).status, 422); // status only changes through the workflow
  assert.equal((await get(`/admin/assistance/${id}`)).billAmountCents, 13000);
  for (const a of ['assistance.status', 'assistance.note', 'assistance.update']) assert.ok(await AuditLog.findOne({ action: a, entityId: id }), a);
});

t('admin assistance endpoints reject anonymous access', async () => {
  const id = await lastRequestId();
  for (const [method, p] of [['GET', '/admin/assistance'], ['GET', `/admin/assistance/${id}`], ['PATCH', `/admin/assistance/${id}/status`], ['POST', `/admin/assistance/${id}/notes`], ['PUT', `/admin/assistance/${id}`]]) {
    const r = await fetch(api + p, { method, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : '{}' });
    assert.equal(r.status, 401, `${method} ${p}`);
  }
});
