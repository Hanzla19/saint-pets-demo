const mongoose = require('mongoose');
const petSchema = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  animalType: { type: String, required: true, trim: true, maxlength: 60 },
  breed: { type: String, trim: true, maxlength: 80 },
  age: { type: String, trim: true, maxlength: 40 },
  active: { type: Boolean, default: true },
}, { timestamps: true });
petSchema.index({ name: 1 });
module.exports = mongoose.model('Pet', petSchema);
