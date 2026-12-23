const mongoose = require('mongoose');
const paymentSchema = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
  membership: { type: mongoose.Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
  amountCents: { type: Number, required: true, min: 0 },
  refundedCents: { type: Number, default: 0 },
  currency: { type: String, default: 'usd' },
  status: {
    type: String,
    enum: ['pending', 'succeeded', 'failed', 'canceled', 'refunded', 'partially_refunded'],
    default: 'pending',
    index: true,
  },
  kind: { type: String, enum: ['initial', 'recurring'], default: 'initial' },
  method: { type: String, default: 'card' },
  // Unique sparse indexes are the backstop against duplicate payment processing.
  stripeCheckoutSessionId: { type: String, unique: true, sparse: true },
  stripePaymentIntentId: { type: String, unique: true, sparse: true },
  stripeInvoiceId: { type: String, unique: true, sparse: true },
  processedEventIds: { type: [String], default: [], select: false }, // webhook idempotency
  paidAt: Date,
  failureReason: String,
  reviewNote: String, // set when something needs the owner's attention (e.g. amount mismatch)
}, { timestamps: true });
module.exports = mongoose.model('Payment', paymentSchema);
