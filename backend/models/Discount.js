const mongoose = require('mongoose');
const discountSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  enabled: { type: Boolean, default: false },
  type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
  value: { type: Number, default: 0, min: 0 }, // percent 0-100, or cents when fixed
  minPets: { type: Number, default: 2, min: 2 },
  appliesTo: { type: String, enum: ['additional_pets', 'all_pets'], default: 'additional_pets' },
}, { timestamps: true });
discountSchema.pre('validate', function (next) {
  if (this.type === 'percent' && this.value > 100) this.invalidate('value', 'Percent cannot exceed 100');
  next();
});
module.exports = mongoose.model('Discount', discountSchema);
