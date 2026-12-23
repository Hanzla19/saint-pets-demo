const multer = require('multer');
const AppError = require('../utils/AppError');

const MAX_FILE = 8 * 1024 * 1024; // 8 MB per file
const MAX_FILES = 8;

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE, files: MAX_FILES, fields: 20, fieldSize: 10 * 1024, parts: 40 },
}).fields([{ name: 'bills', maxCount: 6 }, { name: 'documents', maxCount: 4 }]);

/** Runs multer and turns its errors into clear, consistent API errors. */
module.exports = (req, res, next) => uploader(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return next(new AppError('Each file must be 8 MB or smaller.', 413));
  if (['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE', 'LIMIT_PART_COUNT'].includes(err.code)) return next(new AppError('Too many files. Attach up to 6 bill photos and 4 supporting documents.', 422));
  if (err.code && String(err.code).startsWith('LIMIT_')) return next(new AppError('That upload was too large.', 413));
  return next(new AppError('The upload could not be read. Please try again.', 400));
});
module.exports.MAX_FILE = MAX_FILE;
