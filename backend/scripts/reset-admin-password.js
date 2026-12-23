// Owner lock-out recovery. Run on the server (or on your computer pointed at the live database):
//   ADMIN_EMAIL=you@your-domain.com NEW_ADMIN_PASSWORD='a new long password' npm run reset-admin
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Admin = require('../models/Admin');
const AuditLog = require('../models/AuditLog');

(async () => {
  const { ADMIN_EMAIL, NEW_ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !NEW_ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and NEW_ADMIN_PASSWORD.');
  if (NEW_ADMIN_PASSWORD.length < 12) throw new Error('NEW_ADMIN_PASSWORD must be at least 12 characters.');
  await connectDB();
  const admin = await Admin.findOne({ email: ADMIN_EMAIL.toLowerCase() });
  if (!admin) throw new Error(`No admin account with email ${ADMIN_EMAIL}. (Create the first one with "npm run seed".)`);
  admin.passwordHash = await bcrypt.hash(NEW_ADMIN_PASSWORD, 12);
  admin.failedLogins = 0; admin.lockUntil = undefined;
  await admin.save();
  await AuditLog.create({ admin: admin._id, action: 'admin.password.reset.cli', entityType: 'Admin', entityId: String(admin._id) });
  console.log(`Password reset for ${admin.email}. You can sign in now; please change it again from Settings.`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
