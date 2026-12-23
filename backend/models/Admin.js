const mongoose = require('mongoose');
const adminSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, trim: true, default: 'Owner' },
  passwordHash: { type: String, required: true, select: false },
  failedLogins: { type: Number, default: 0 },
  lockUntil: Date,
  lastLoginAt: Date,
}, { timestamps: true });
module.exports = mongoose.model('Admin', adminSchema);
