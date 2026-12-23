const { env } = require('../config/env');
const AppError = require('../utils/AppError');

function notFound(req, res) {
  res.status(404).json({ error: 'Not found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message;
  if (err.code === 11000) { status = 409; message = 'Duplicate value'; }
  if (err.name === 'ValidationError') { status = 422; message = 'Validation failed'; }
  if (err.name === 'CastError') { status = 400; message = 'Invalid identifier'; }
  if (status >= 500) {
    // Deliberate AppErrors (e.g. "Payment service is unavailable, try again") carry customer-safe wording: keep it.
    // Only UNEXPECTED errors are hidden in production, because their text can expose internals.
    if (err instanceof AppError) console.warn(`[${status}] ${err.message}`);
    else { console.error(err); if (env.isProd) message = 'Internal server error'; }
  }
  res.status(status).json({ error: message, ...(err.details ? { details: err.details } : {}) });
}
module.exports = { notFound, errorHandler };
