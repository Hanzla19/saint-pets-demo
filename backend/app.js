const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const { ZodError } = require('zod');
const { env } = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.set('trust proxy', 1);
// Safety net: behind a proxy that reports plain http, send visitors to the https address (health checks are exempt).
if (env.isProd && /^https:\/\//i.test(env.publicSiteUrl)) {
  const host = new URL(env.publicSiteUrl).host; // never trust the request's Host header for a redirect target
  app.use((req, res, next) => (req.headers['x-forwarded-proto'] === 'http' && !req.path.startsWith('/api/health') ? res.redirect(301, `https://${host}${req.originalUrl}`) : next()));
}

// Website CSP: only our own scripts, styles, fonts and API; images may also be data:/blob: (admin previews).
// Enforced by default (verified in a real browser across the whole site); CSP_MODE=report-only or off are escape hatches.
const csp = {
  useDefaults: false, reportOnly: env.cspMode === 'report-only',
  directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'self'"], frameAncestors: ["'none'"], formAction: ["'self'"] },
};
app.use(helmet({ contentSecurityPolicy: env.cspMode === 'off' ? false : csp, crossOriginEmbedderPolicy: false }));
app.use(cors({ origin: env.clientUrl.split(',').map((s) => s.trim()), credentials: true }));

// Stripe webhook needs the raw body for signature verification, so it is mounted BEFORE express.json().
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), require('./controllers/registrationController').stripeWebhook);

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false }));
// Liveness (is the process up) and readiness (can it reach the database). Point your uptime monitor at /ready.
app.get('/api/health/ready', (req, res) => { const up = mongoose.connection.readyState === 1; res.status(up ? 200 : 503).json({ ok: up, database: up ? 'up' : 'down' }); });
app.use('/api', routes);

if (env.serveFrontend) {
  const index = path.join(env.frontendDist, 'index.html');
  if (!fs.existsSync(index)) console.warn(`[config] SERVE_FRONTEND is on but ${index} does not exist. Run "npm run build" first.`);
  // Hashed build files can be cached for a year; everything else must be revalidated so updates show immediately.
  app.use(express.static(env.frontendDist, { index: false, maxAge: '1y', immutable: true, setHeaders: (res, file) => { if (!file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'no-cache'); } }));
  // Single-page-app fallback for any website route. Missing asset/photo/logo files stay real 404s.
  app.get(/^\/(?!api\/|assets\/|photos\/|brand\/).*/, (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(index); });
}
app.use(notFound);
app.use((err, req, res, next) => {
  // zod's `message` is read-only, so build the response instead of trying to edit the error.
  if (err instanceof ZodError) {
    return res.status(422).json({ error: 'Validation failed', details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
  }
  return errorHandler(err, req, res, next);
});

module.exports = app;
