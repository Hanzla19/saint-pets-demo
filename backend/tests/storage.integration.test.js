// Same assistance flow, but with STORAGE_DRIVER=database: nothing touches the server's disk.
process.env.NODE_ENV = 'test'; process.env.JWT_SECRET = 's'.repeat(40); process.env.ASSISTANCE_RATE_LIMIT = '1000'; process.env.STORAGE_DRIVER = 'database';
const os = require('os'); const fs = require('fs'); const path = require('path');
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-nodisk-'));
const DB = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/saintpets_store_' + Date.now();
const test = require('node:test'); const assert = require('node:assert/strict');
const mongoose = require('mongoose'); const bcrypt = require('bcryptjs');
const app = require('../app'); const email = require('../services/email');
const m = (n) => require(`../models/${n}`);
const [Admin, Member, Pet, Membership, MembershipPlan, UploadedDocument, FileBlob, WebsiteSettings] = ['Admin', 'Member', 'Pet', 'Membership', 'MembershipPlan', 'UploadedDocument', 'FileBlob', 'WebsiteSettings'].map(m);
let server, api, cookie, dbUp = false;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(Array.from({ length: 300 }, (_, i) => i % 251))]);
const t = (n, f) => test(n, async (c) => { if (!dbUp) return c.skip('no database'); await f(c); });
async function submit(files) {
  const fd = new FormData();
  Object.entries({ memberId: 'SP-AAAAA-AAAAA', ownerName: 'Alice Active', petName: 'Rex', clinicName: 'Vet', clinicAddress: '1 St', clinicPhone: '619-555-0123', billAmount: '50' }).forEach(([k, v]) => fd.append(k, v));
  files.forEach((f) => fd.append('bills', new Blob([f.buf]), f.name));
  const r = await fetch(api + '/public/assistance', { method: 'POST', body: fd }); return { status: r.status, body: await r.json() };
}
test.before(async () => {
  try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; }
  await Promise.all(Object.values(mongoose.models).map((x) => x.init()));
  server = app.listen(0); api = `http://127.0.0.1:${server.address().port}/api`; email.setTransport({ sendMail: async () => ({}) });
  await Admin.create({ email: 'o@x.test', passwordHash: await bcrypt.hash('correct-horse-battery', 10) }); await WebsiteSettings.get();
  const plan = await MembershipPlan.create({ key: '3-month', name: '3-Month', durationMonths: 3, monthlyPriceCents: 3999 });
  const member = await Member.create({ memberId: 'SP-AAAAA-AAAAA', fullName: 'Alice Active', email: 'a@x.com', phone: '619-555-0100', address: { city: 'SD', state: 'CA', zip: '92101' }, status: 'active' });
  const pets = await Pet.insertMany([{ member: member._id, name: 'Rex', animalType: 'Dog' }]);
  await Membership.create({ member: member._id, plan: plan._id, pets: pets.map((p) => p._id), durationMonths: 3, billingModel: 'upfront', status: 'active', startDate: new Date(), endDate: new Date(Date.now() + 60 * 864e5) });
  const r = await fetch(api + '/admin/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'o@x.test', password: 'correct-horse-battery' }) }); cookie = r.headers.getSetCookie()[0].split(';')[0];
});
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } });

t('bills are stored inside the database, not on disk, and come back byte-for-byte to admins only', async () => {
  const r = await submit([{ name: 'bill.png', buf: PNG }]); assert.equal(r.status, 201);
  assert.equal(fs.readdirSync(process.env.UPLOAD_DIR).length, 0, 'nothing may be written to the server disk');
  const doc = await UploadedDocument.findOne(); assert.match(doc.storedName, /^[a-f0-9]{48}\.png$/);
  assert.equal(await FileBlob.countDocuments({ name: doc.storedName }), 1);
  assert.equal((await fetch(`${api}/admin/documents/${doc.id}`)).status, 401);
  const ok = await fetch(`${api}/admin/documents/${doc.id}`, { headers: { cookie } });
  assert.equal(ok.status, 200); assert.equal(ok.headers.get('content-type'), 'image/png'); assert.deepEqual(Buffer.from(await ok.arrayBuffer()), PNG);
});
t('a rejected upload leaves no stored files behind', async () => {
  const before = await FileBlob.countDocuments();
  const r = await submit([{ name: 'ok.png', buf: PNG }, { name: 'evil.png', buf: Buffer.from('MZ' + 'x'.repeat(40)) }]); assert.equal(r.status, 422);
  assert.equal(await FileBlob.countDocuments(), before);
});
t('a stored-file record whose data is gone is a clean 404, not a crash', async () => {
  const doc = await UploadedDocument.findOne(); await FileBlob.deleteOne({ name: doc.storedName });
  assert.equal((await fetch(`${api}/admin/documents/${doc.id}`, { headers: { cookie } })).status, 404);
});
