const mongoose = require('mongoose');
const settingsSchema = new mongoose.Schema({
  singleton: { type: String, default: 'main', unique: true },
  businessName: { type: String, default: 'Saint Pets' },
  businessDescription: { type: String, default: '' },
  supportPhone: { type: String, default: '' },   // placeholder until client supplies
  smsNumber: { type: String, default: '' },
  supportEmail: { type: String, default: '' },
  businessAddress: { type: String, default: 'San Diego, California, USA' },
  siteUrl: { type: String, default: '' }, // public https URL of the deployed site; used for QR codes and Stripe return links
  announcement: { type: String, default: '' },
  membershipTarget: { type: Number, default: 500, min: 1 },
  countMode: { type: String, enum: ['unique_owners', 'paid_memberships'], default: 'unique_owners' },
  // null = not yet decided by client. Checkout stays disabled until set.
  billingModel: { type: String, enum: ['monthly', 'upfront', null], default: null },
  liveCheckoutEnabled: { type: Boolean, default: false },
  expiryReminderDays: { type: Number, default: 14, min: 0, max: 90 }, // 0 turns reminders off
  notifyEmail: { type: String, default: '' }, // where new assistance requests are announced
  reuseWaitDays: { type: Number, default: 30, min: 0 },
  assistancePercent: { type: Number, default: 95, min: 0, max: 100 },
}, { timestamps: true });
settingsSchema.statics.get = async function () {
  return this.findOneAndUpdate({ singleton: 'main' }, { $setOnInsert: { singleton: 'main' } }, { upsert: true, new: true });
};
module.exports = mongoose.model('WebsiteSettings', settingsSchema);
