process.env.NODE_ENV = 'test'; process.env.JWT_SECRET = 'w'.repeat(40);
const DB = 'mongodb://127.0.0.1:27017/saintpets_reset_' + Date.now();
const test = require('node:test'); const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process'); const path = require('path');
const mongoose = require('mongoose'); const bcrypt = require('bcryptjs');
const app = require('../app'); const Admin = require('../models/Admin'); const AuditLog = require('../models/AuditLog');
let dbUp = false; let server; let api;
const run = (env) => spawnSync('node', [path.join(__dirname, '..', 'scripts', 'reset-admin-password.js')], { env: { ...process.env, MONGODB_URI: DB, ...env }, encoding: 'utf8' });
const login = (password) => fetch(`${api}/admin/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'owner@saintpets.test', password }) });
const t = (n, f) => test(n, async (c) => { if (!dbUp) return c.skip('no database'); await f(c); });
test.before(async () => { try { await mongoose.connect(DB, { serverSelectionTimeoutMS: 2500 }); dbUp = true; } catch { return; } server = app.listen(0); api = `http://127.0.0.1:${server.address().port}/api`;
  await Admin.create({ email: 'owner@saintpets.test', passwordHash: await bcrypt.hash('the-forgotten-password', 10), failedLogins: 3, lockUntil: new Date(Date.now() + 3600e3) }); });
test.after(async () => { if (dbUp) { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); } });

t('a locked-out owner can recover access from the command line, and it is audited', async () => {
  assert.equal((await login('the-forgotten-password')).status, 429); // currently locked
  const bad = run({ ADMIN_EMAIL: 'owner@saintpets.test', NEW_ADMIN_PASSWORD: 'short' }); assert.equal(bad.status, 1); assert.match(bad.stderr, /12 characters/);
  const none = run({ ADMIN_EMAIL: 'nobody@x.test', NEW_ADMIN_PASSWORD: 'a-new-long-password-1' }); assert.equal(none.status, 1); assert.match(none.stderr, /No admin account/);
  const ok = run({ ADMIN_EMAIL: 'Owner@SaintPets.test', NEW_ADMIN_PASSWORD: 'a-new-long-password-1' }); assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /Password reset/);
  assert.equal((await login('the-forgotten-password')).status, 401);
  assert.equal((await login('a-new-long-password-1')).status, 200);
  assert.ok(await AuditLog.findOne({ action: 'admin.password.reset.cli' }));
});
