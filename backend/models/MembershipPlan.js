const mongoose = require('mongoose');
const planSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  durationMonths: { type: Number, required: true, enum: [3, 6, 12] },
  monthlyPriceCents: { type: Number, required: true, min: 1 },
  features: [String],
  active: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true });
module.exports = mongoose.model('MembershipPlan', planSchema);
