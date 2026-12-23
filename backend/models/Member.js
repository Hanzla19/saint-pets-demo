const mongoose = require('mongoose');
const memberSchema = new mongoose.Schema({
  memberId: { type: String, required: true, unique: true, index: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, trim: true },
  address: {
    line1: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    zip: { type: String, required: true, trim: true },
  },
  status: { type: String, enum: ['pending', 'active', 'inactive'], default: 'pending', index: true },
  stripeCustomerId: { type: String, index: true, sparse: true },
  adminNotes: { type: String, maxlength: 2000 },
}, { timestamps: true });
memberSchema.index({ fullName: 1 });
memberSchema.index({ 'address.city': 1, 'address.state': 1 });
module.exports = mongoose.model('Member', memberSchema);
