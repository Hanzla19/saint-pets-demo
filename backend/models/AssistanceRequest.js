const mongoose = require('mongoose');
const STATUSES = ['new', 'under_review', 'contacting_clinic', 'approved', 'completed', 'rejected'];
const requestSchema = new mongoose.Schema({
  requestNumber: { type: String, required: true, unique: true },
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
  membership: { type: mongoose.Schema.Types.ObjectId, ref: 'Membership', required: true },
  pet: { type: mongoose.Schema.Types.ObjectId, ref: 'Pet', required: true },
  clinicName: { type: String, required: true, trim: true },
  clinicAddress: { type: String, required: true, trim: true },
  clinicPhone: { type: String, required: true, trim: true },
  billAmountCents: { type: Number, required: true, min: 0 },
  description: { type: String, maxlength: 3000 },
  documents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'UploadedDocument' }],
  status: { type: String, enum: STATUSES, default: 'new', index: true },
  internalNotes: [{ text: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }, at: { type: Date, default: Date.now } }],
  history: [{ status: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }, at: { type: Date, default: Date.now }, note: String }],
  resolution: String,
  approvedAt: Date, // when first approved/completed; drives the reuse-wait rule
  resolvedAt: Date,
}, { timestamps: true });
requestSchema.statics.STATUSES = STATUSES;
module.exports = mongoose.model('AssistanceRequest', requestSchema);
