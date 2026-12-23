const B = require('path').join(__dirname, '..', 'backend') + '/';
const mongoose = require(B + 'node_modules/mongoose'); const { PNG } = require(B + 'node_modules/pngjs');
const m = (n) => require(B + 'models/' + n);
const [Member, Pet, Membership, Plan, Payment, Settings, Discount, Doc, Req, Blob] = ['Member', 'Pet', 'Membership', 'MembershipPlan', 'Payment', 'WebsiteSettings', 'Discount', 'UploadedDocument', 'AssistanceRequest', 'FileBlob'].map(m);
const day = 864e5; const now = Date.now();
function billPng() { // a plausible-looking "receipt" so thumbnails render something real
  const p = new PNG({ width: 480, height: 640 });
  for (let y = 0; y < 640; y++) for (let x = 0; x < 480; x++) { const i = (480 * y + x) << 2; const line = y > 60 && y % 28 < 6 && x > 40 && x < 440 - (y * 7) % 160; const v = line ? 60 : 250; p.data[i] = v; p.data[i + 1] = v; p.data[i + 2] = v - (line ? 0 : 8); p.data[i + 3] = 255; }
  return PNG.sync.write(p);
}
(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await Settings.get();
  await Settings.updateOne({ singleton: 'main' }, { billingModel: 'upfront', liveCheckoutEnabled: true, supportPhone: '(619) 555-0100', smsNumber: '(619) 555-0101', supportEmail: 'help@saintpets.test', businessDescription: 'Saint Pets is a pet care membership that gives your pets access to dedicated assistance with eligible veterinary and pet-care expenses, backed by real human support.', siteUrl: 'http://127.0.0.1:5100' });
  await Discount.updateMany({}, { name: 'Multiple-pet discount', value: 10, enabled: true, type: 'percent', minPets: 2, appliesTo: 'additional_pets' });
  const plans = Object.fromEntries((await Plan.find()).map((p) => [p.durationMonths, p]));
  const people = [
    ['SP-K7M2Q-9XWBD', 'Alice Active', 'San Diego', 'CA', ['Rex:Dog', 'Mia:Cat'], 'active', 3, -30, 60], ['SP-R4T8N-2HJPC', 'Bob Marley-Jones', 'Los Angeles', 'CA', ['Buddy:Dog'], 'active', 12, -100, 260],
    ['SP-W3X6Z-7DKQE', 'Carla Mendoza', 'San Diego', 'CA', ['Coco:Dog', 'Luna:Cat', 'Pip:Rabbit'], 'active', 6, -60, 120], ['SP-B9C5V-4MFRT', 'Dan Expired', 'Austin', 'TX', ['Dash:Dog'], 'expired', 3, -120, -30],
    ['SP-H2G8J-6NSXA', 'Eve Pending', 'Reno', 'NV', ['Echo:Cat'], 'pending', 3, 0, 0], ['SP-L5P7M-3BTWY', 'Frank Refunded', 'Phoenix', 'AZ', ['Finn:Dog'], 'refunded', 6, -20, 160],
  ];
  const ids = {};
  for (const [mid, name, city, st, pets, status, months, startOff, endOff] of people) {
    const mem = await Member.create({ memberId: mid, fullName: name, email: `${mid.toLowerCase()}@example.com`, phone: '619-555-01' + String(10 + Object.keys(ids).length), address: { line1: '12 Palm St', city, state: st, zip: '92101' }, status: status === 'pending' ? 'pending' : 'active', createdAt: new Date(now + (startOff - 1) * day) });
    const ps = await Pet.insertMany(pets.map((s) => ({ member: mem._id, name: s.split(':')[0], animalType: s.split(':')[1], breed: s.endsWith('Dog') ? 'Mixed' : undefined })));
    const per = 3999 * ps.length; const total = per * months - (ps.length > 1 ? Math.round(3999 * 0.1) * (ps.length - 1) * months : 0);
    const ms = await Membership.create({ member: mem._id, plan: plans[months]._id, pets: ps.map((p) => p._id), durationMonths: months, billingModel: 'upfront', status, startDate: status === 'pending' ? undefined : new Date(now + startOff * day), endDate: status === 'pending' ? undefined : new Date(now + endOff * day), pricing: { petCount: ps.length, discountMonthlyCents: ps.length > 1 ? Math.round(3999 * 0.1) * (ps.length - 1) : 0, discount: ps.length > 1 ? { name: 'Multiple-pet discount' } : null } });
    await Payment.create({ member: mem._id, membership: ms._id, amountCents: total, refundedCents: status === 'refunded' ? total : 0, status: status === 'pending' ? 'pending' : status === 'refunded' ? 'refunded' : 'succeeded', stripeCheckoutSessionId: name === 'Alice Active' ? 'cs_test_browserpaid0001' : undefined, stripePaymentIntentId: 'pi_' + mid.slice(3, 11).replace('-', ''), paidAt: new Date(now + startOff * day), createdAt: new Date(now + startOff * day) });
    ids[name] = { mem, ps, ms };
  }
  const a = ids['Alice Active']; const c = ids['Carla Mendoza'];
  const png = billPng();
  async function request(who, pet, num, clinic, cents, status, text) {
    const nm = require('crypto').randomBytes(24).toString('hex') + '.png'; await Blob.create({ name: nm, data: png });
    const d = await Doc.create({ member: who.mem._id, originalName: 'vet-bill.png', storedName: nm, mimeType: 'image/png', sizeBytes: png.length, kind: 'bill' });
    const r = await Req.create({ requestNumber: num, member: who.mem._id, membership: who.ms._id, pet: pet._id, clinicName: clinic, clinicAddress: '88 Harbor Dr, San Diego, CA 92101', clinicPhone: '619-555-0142', billAmountCents: cents, description: text, documents: [d._id], status, history: [{ status: 'new', note: 'Submitted by member' }] });
    await Doc.updateOne({ _id: d._id }, { request: r._id });
  }
  await request(a, a.ps[0], 'SR-3KQ8TW', 'Harbor Veterinary Clinic', 184000, 'new', 'Emergency surgery after swallowing a toy.');
  await request(c, c.ps[1], 'SR-9PX4MD', 'Bayside Animal Hospital', 32550, 'contacting_clinic', 'Dental cleaning and one extraction.');
  console.log('seeded'); await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
