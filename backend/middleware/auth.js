const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const Admin = require('../models/Admin');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const COOKIE = 'sp_admin';

const requireAdmin = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  const token = req.cookies?.[COOKIE] || (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) throw new AppError('Authentication required', 401);
  let payload;
  try { payload = jwt.verify(token, env.jwtSecret); } catch { throw new AppError('Session expired or invalid', 401); }
  const admin = await Admin.findById(payload.sub);
  if (!admin) throw new AppError('Authentication required', 401);
  req.admin = admin;
  next();
});

module.exports = { requireAdmin, COOKIE };
