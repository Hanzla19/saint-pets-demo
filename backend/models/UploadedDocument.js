const mongoose = require('mongoose');
const docSchema = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
  request: { type: mongoose.Schema.Types.ObjectId, ref: 'AssistanceRequest' },
  originalName: String,
  storedName: { type: String, required: true, unique: true }, // random name; never served publicly
  mimeType: { type: String, required: true },
  sizeBytes: { type: Number, required: true },
  kind: { type: String, enum: ['bill', 'supporting'], default: 'bill' },
}, { timestamps: true });
module.exports = mongoose.model('UploadedDocument', docSchema);
