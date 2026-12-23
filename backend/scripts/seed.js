// Idempotent. Creates the owner account, the three plans, default settings and a DISABLED discount.
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { env } = require('../config/env');
const connectDB = require('../config/db');
const Admin = require('../models/Admin');
const MembershipPlan = require('../models/MembershipPlan');
const Discount = require('../models/Discount');
const WebsiteSettings = require('../models/WebsiteSettings');

const FEATURES = [
  'Access to 24/7 human support',
  'Visit any veterinarian you choose',
  'Up to 95% of eligible bills handled, per membership terms',
  'Eligible again after 30 days, per membership terms',
];

(async () => {
  await connectDB();
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    if (ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
    const exists = await Admin.findOne({ email: ADMIN_EMAIL.toLowerCase() });
    if (!exists) {
      await Admin.create({ email: ADMIN_EMAIL, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12) });
      console.log('Admin created:', ADMIN_EMAIL);
    } else console.log('Admin already exists, left unchanged.');
  } else console.log('ADMIN_EMAIL/ADMIN_PASSWORD not set, skipped admin creation.');

  const plans = [[3, '3-Month Membership'], [6, '6-Month Membership'], [12, '12-Month Membership']];
  for (const [i, [months, name]] of plans.entries()) {
    await MembershipPlan.updateOne({ key: `${months}-month` },
      { $setOnInsert: { key: `${months}-month`, name, durationMonths: months, monthlyPriceCents: 3999, features: FEATURES, sortOrder: i } },
      { upsert: true });
  }
  await WebsiteSettings.get();
  if (!(await Discount.countDocuments())) {
    await Discount.create({ name: 'Multiple-pet discount', enabled: false, type: 'percent', value: 0, minPets: 2 });
  }
  console.log('Seed complete.');
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
