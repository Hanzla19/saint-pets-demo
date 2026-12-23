const test = require('node:test');
const assert = require('node:assert/strict');
const { checkConfig } = require('../config/env');

const good = { isProd: true, rehearsal: false, jwtSecret: 'a'.repeat(48), publicSiteUrl: 'https://saintpets.example', clientUrl: 'https://saintpets.example', mongoUri: 'mongodb+srv://u:p@cluster0.abc.mongodb.net/saint-pets', stripeSecretKey: 'sk_live_x', stripeWebhookSecret: 'whsec_x', emailProvider: 'smtp', storageDriver: 'database', cookieSameSite: 'lax' };

test('a correct production configuration has no errors and no warnings', () => {
  assert.deepEqual(checkConfig(good), { errors: [], warnings: [] });
});
test('production refuses to start with unsafe or unfinished settings', () => {
  const bad = (o) => checkConfig({ ...good, ...o }).errors.join(' | ');
  assert.match(bad({ jwtSecret: 'short' }), /JWT_SECRET/);
  assert.match(bad({ jwtSecret: undefined }), /JWT_SECRET/);
  assert.match(bad({ jwtSecret: 'replace-with-a-long-random-string-at-least-32-chars' }), /placeholder/);
  assert.match(bad({ publicSiteUrl: 'http://saintpets.example' }), /PUBLIC_SITE_URL/);
  assert.match(bad({ clientUrl: 'http://localhost:5173' }), /CLIENT_URL/);
  assert.match(bad({ mongoUri: 'mongodb://127.0.0.1:27017/x' }), /MONGODB_URI/);
  assert.match(bad({ stripeWebhookSecret: undefined }), /STRIPE_WEBHOOK_SECRET/); // paid-but-never-confirmed would be catastrophic
  assert.match(bad({ cookieSameSite: 'none', clientUrl: 'http://x.test' }), /CLIENT_URL|COOKIE_SAMESITE/);
});
test('softer problems are warnings, not blockers', () => {
  const w = (o) => checkConfig({ ...good, ...o }).warnings.join(' | ');
  assert.match(w({ stripeSecretKey: 'sk_test_x' }), /TEST mode/); assert.match(w({ stripeSecretKey: undefined }), /cannot pay/);
  assert.match(w({ emailProvider: '' }), /no emails/); assert.match(w({ storageDriver: 'disk' }), /wipes its disk/);
});
test('rehearsal mode lets you run production settings on your own computer, with warnings', () => {
  const r = checkConfig({ ...good, rehearsal: true, publicSiteUrl: 'http://localhost:5000', clientUrl: 'http://localhost:5000', mongoUri: 'mongodb://127.0.0.1:27017/x' });
  assert.equal(r.errors.length, 0); assert.ok(r.warnings.length >= 3);
});
test('development is permissive but still needs a strong JWT secret', () => {
  assert.equal(checkConfig({ isProd: false, jwtSecret: 'a'.repeat(40) }).errors.length, 0);
  assert.equal(checkConfig({ isProd: false, jwtSecret: 'abc' }).errors.length, 1);
});
