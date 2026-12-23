process.env.NODE_ENV = 'test'; process.env.JWT_SECRET = 'q'.repeat(40); process.env.ASSISTANCE_RATE_LIMIT = '3';
const test = require('node:test'); const assert = require('node:assert/strict');
const app = require('../app');
// No database needed: requests are rejected by the limiter or by validation before any lookup.
test('the assistance endpoint is rate limited per IP so Member IDs cannot be guessed in bulk', async () => {
  const server = app.listen(0); const url = `http://127.0.0.1:${server.address().port}/api/public/assistance`;
  const codes = [];
  for (let i = 0; i < 6; i++) { const fd = new FormData(); fd.append('memberId', 'nope'); codes.push((await fetch(url, { method: 'POST', body: fd })).status); }
  server.close();
  assert.deepEqual(codes.slice(0, 3), [422, 422, 422]); assert.deepEqual(codes.slice(3), [429, 429, 429]);
});
