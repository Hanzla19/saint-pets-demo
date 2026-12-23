const { assertEnv, env } = require('./config/env');
assertEnv();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const app = require('./app');

connectDB()
  .then(() => {
    // Hourly: mark memberships past their end date as expired, then send renewal reminders. Also runs at startup.
    const { expireOverdueMemberships } = require('./services/membershipService');
    const { sendExpiryReminders } = require('./services/reminderService');
    const sweep = () => expireOverdueMemberships().then((r) => r.expired && console.log(`Expired ${r.expired} membership(s)`))
      .then(() => sendExpiryReminders()).then((r) => r.sent && console.log(`Sent ${r.sent} renewal reminder(s)`))
      .catch((e) => console.error('Hourly sweep failed:', e.message));
    sweep(); setInterval(sweep, 60 * 60 * 1000).unref();
    const server = app.listen(env.port, () => console.log(`Saint Pets listening on :${env.port} (${env.nodeEnv}${env.serveFrontend ? ', serving website' : ', API only'})`));
    // Finish in-flight requests, then close the database cleanly (hosts send SIGTERM on every deploy).
    const stop = (sig) => { console.log(`${sig} received, shutting down`); server.close(() => mongoose.disconnect().finally(() => process.exit(0))); setTimeout(() => process.exit(1), 10000).unref(); };
    process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'));
  })
  .catch((e) => { console.error('Startup failed:', e.message); process.exit(1); });
