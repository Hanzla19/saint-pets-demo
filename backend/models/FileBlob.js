const mongoose = require('mongoose');
// Used only when STORAGE_DRIVER=database. Files are at most 8 MB, well under MongoDB's 16 MB document limit.
const schema = new mongoose.Schema({ name: { type: String, required: true, unique: true }, data: { type: Buffer, required: true } }, { timestamps: { createdAt: true, updatedAt: false } });
module.exports = mongoose.model('FileBlob', schema);
