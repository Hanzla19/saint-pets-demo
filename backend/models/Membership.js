const mongoose = require('mongoose');
const membershipSchema = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'MembershipPlan', required: true },
  pets: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Pet' }],
  durationMonths: { type: Number, required: true },
  billingModel: { type: String, enum: ['monthly', 'upfront'], required: true },
  status: {
    type: String,
    enum: ['pending', 'active', 'past_due', 'expired', 'cancelled', 'refunded'],
    default: 'pending',
  },
  startDate: Date,
  endDate: Date,
  pricing: {
    petCount: Number,
    monthlyPriceCents: Number,
    subtotalMonthlyCents: Number,
    discountMonthlyCents: Number,
    monthlyTotalCents: Number,
    fullTermTotalCents: Number,
    discount: { type: mongoose.Schema.Types.Mixed, default: null }, // snapshot of the applied discount
  },
  stripeSubscriptionId: { type: String, sparse: true, index: true },
  subscriptionCancelScheduled: { type: Boolean, default: false }, // monthly plans end after the term
  renewalStatus: { type: String, enum: ['none', 'auto', 'manual', 'cancelled'], default: 'none' },
  renewalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Membership', default: null },
  lastUsedAt: Date, // last approved/completed assistance, drives the reuse rule
  expiryReminderSentAt: Date,
}, { timestamps: true });
membershipSchema.index({ status: 1, endDate: 1 });
module.exports = mongoose.model('Membership', membershipSchema);
