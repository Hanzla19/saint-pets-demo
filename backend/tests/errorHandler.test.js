process.env.NODE_ENV = 'production';
const test = require('node:test'); const assert = require('node:assert/strict');
const { errorHandler } = require('../middleware/errorHandler'); const AppError = require('../utils/AppError');
const run = (err) => { let out; const res = { status(c) { out = { status: c }; return this; }, json(b) { out.body = b; } }; const log = console.error; const warn = console.warn; console.error = () => {}; console.warn = () => {}; try { errorHandler(err, {}, res, () => {}); } finally { console.error = log; console.warn = warn; } return out; };

test('in production, deliberate customer-facing errors keep their wording, even at 5xx', () => {
  const r = run(new AppError('Payment service is unavailable. Please try again shortly.', 502));
  assert.equal(r.status, 502); assert.equal(r.body.error, 'Payment service is unavailable. Please try again shortly.');
  assert.equal(run(new AppError('Payments are not configured yet.', 503)).body.error, 'Payments are not configured yet.');
});
test('in production, UNEXPECTED errors never leak their message', () => {
  const r = run(new Error('connect ECONNREFUSED 10.0.0.5:27017 (internal detail)'));
  assert.equal(r.status, 500); assert.equal(r.body.error, 'Internal server error'); assert.ok(!JSON.stringify(r.body).includes('10.0.0.5'));
});
test('client errors and database errors are mapped to friendly statuses', () => {
  assert.equal(run(new AppError('Nope', 404)).status, 404);
  assert.equal(run(Object.assign(new Error('x'), { code: 11000 })).status, 409);
  assert.equal(run(Object.assign(new Error('x'), { name: 'CastError' })).status, 400);
});
