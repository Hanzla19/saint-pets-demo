require('dotenv').config();
const fs = require('fs');
const path = require('path');

const isProd = (process.env.NODE_ENV || 'development') === 'production';
const frontendDist = process.env.FRONTEND_DIST || path.join(__dirname, '..', '..', 'frontend', 'dist');
const hasBuild = fs.existsSync(path.join(frontendDist, 'index.html'));
const serveFrontend = process.env.SERVE_FRONTEND ? process.env.SERVE_FRONTEND === 'true' : isProd && hasBuild;
const sameSite = (process.env.COOKIE_SAMESITE || '').toLowerCase();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  publicSiteUrl: process.env.PUBLIC_SITE_URL || process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/saint-pets',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  // One server for everything: in production the API also serves the built website (same origin, simplest and safest cookies).
  serveFrontend, frontendDist,
  // 'lax' when the site and API share an origin; 'none' (+Secure) only if the API lives on a different domain.
  cookieSameSite: ['lax', 'strict', 'none'].includes(sameSite) ? sameSite : (serveFrontend ? 'lax' : isProd ? 'none' : 'lax'),
  // Content-Security-Policy for the website: 'enforce' (default), 'report-only' (log only) or 'off'.
  cspMode: ['enforce', 'report-only', 'off'].includes(process.env.CSP_MODE) ? process.env.CSP_MODE : 'enforce',
  storageDriver: process.env.STORAGE_DRIVER === 'database' ? 'database' : 'disk',
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads'),
  emailProvider: (process.env.EMAIL_PROVIDER || '').toLowerCase(), // 'smtp' to send; anything else only logs
  emailFrom: process.env.EMAIL_FROM || 'Saint Pets <no-reply@localhost>',
  smtp: { host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL,
  stripeSecretKey: process.env.STRIPE_SECRET_KEY,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  rehearsal: process.env.PRODUCTION_REHEARSAL === 'true', // lets you run production mode on your own computer
};

/** Returns { errors, warnings }. Errors stop a production server from starting; warnings are printed. */
function checkConfig(e = env) {
  const errors = []; const warnings = [];
  if (!e.jwtSecret || e.jwtSecret.length < 32) errors.push('JWT_SECRET must be set and at least 32 characters long.');
  else if (/replace-with|change-?me|example|secret-here/i.test(e.jwtSecret)) errors.push('JWT_SECRET still looks like the example placeholder. Generate a real one (see docs/DEPLOYMENT.md).');
  if (e.isProd) {
    const bucket = e.rehearsal ? warnings : errors;
    if (!/^https:\/\//i.test(e.publicSiteUrl)) bucket.push('PUBLIC_SITE_URL must be your real https:// website address (it is used in emails, QR codes and Stripe return links).');
    if (!/^https:\/\//i.test(e.clientUrl)) bucket.push('CLIENT_URL must be your real https:// website address.');
    if (/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(e.mongoUri)) bucket.push('MONGODB_URI points at this computer. Use your MongoDB Atlas connection string.');
    if (e.stripeSecretKey && !e.stripeWebhookSecret) errors.push('STRIPE_WEBHOOK_SECRET is required when STRIPE_SECRET_KEY is set. Without it, no payment can ever be confirmed.');
    if (!e.stripeSecretKey) warnings.push('STRIPE_SECRET_KEY is not set: customers cannot pay.');
    else if (/^sk_test_/.test(e.stripeSecretKey)) warnings.push('Stripe is in TEST mode: no real money will move. Switch to live keys when you are ready to launch.');
    if (e.emailProvider !== 'smtp') warnings.push('EMAIL_PROVIDER is not "smtp": no emails will be sent (welcome emails, request alerts, reminders).');
    if (e.storageDriver === 'disk') warnings.push('Uploaded bills are stored on this server\u2019s disk. If your host wipes its disk on redeploy, they will be lost: use a persistent disk or set STORAGE_DRIVER=database.');
    if (e.cookieSameSite === 'none' && !/^https:\/\//i.test(e.clientUrl)) errors.push('COOKIE_SAMESITE=none needs an https CLIENT_URL.');
  }
  return { errors, warnings };
}

function assertEnv() {
  const { errors, warnings } = checkConfig();
  warnings.forEach((w) => console.warn(`[config] warning: ${w}`));
  if (errors.length) throw new Error(`Configuration problems:\n - ${errors.join('\n - ')}`);
}

module.exports = { env, assertEnv, checkConfig };
