const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const Admin = require('../models/Admin');
const { env } = require('../config/env');
const { COOKIE } = require('../middleware/auth');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const audit = require('../utils/audit');

const loginSchema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
// Used so unknown emails cost the same time as wrong passwords.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const cookieOpts = () => ({
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.cookieSameSite,
  maxAge: 8 * 60 * 60 * 1000,
  path: '/',
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const admin = await Admin.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (admin?.lockUntil && admin.lockUntil > new Date()) throw new AppError('Too many attempts. Try again later.', 429);

  const ok = await bcrypt.compare(password, admin ? admin.passwordHash : DUMMY_HASH);
  if (!admin || !ok) {
    if (admin) {
      admin.failedLogins += 1;
      if (admin.failedLogins >= MAX_FAILS) { admin.lockUntil = new Date(Date.now() + LOCK_MS); admin.failedLogins = 0; }
      await admin.save();
    }
    throw new AppError('Invalid email or password', 401);
  }
  admin.failedLogins = 0; admin.lockUntil = undefined; admin.lastLoginAt = new Date();
  await admin.save();

  const token = jwt.sign({ sub: admin.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
  res.cookie(COOKIE, token, cookieOpts());
  req.admin = admin;
  await audit(req, 'admin.login', 'Admin', admin.id);
  res.json({ admin: { id: admin.id, email: admin.email, name: admin.name } });
});

const logout = (req, res) => {
  res.clearCookie(COOKIE, { ...cookieOpts(), maxAge: undefined });
  res.json({ ok: true });
};

const me = (req, res) => res.json({ admin: { id: req.admin.id, email: req.admin.email, name: req.admin.name } });

module.exports = { login, logout, me };
