const { z } = require('zod');
const Membership = require('../models/Membership');
const WebsiteSettings = require('../models/WebsiteSettings');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const audit = require('../utils/audit');
const notify = require('../services/notifications');
const { renewalInfo, startRenewal, signRenewalToken, renewalUrl, LINK_DAYS } = require('../services/renewalService');

const info = asyncHandler(async (req, res) => res.json(await renewalInfo(req.params.token)));

const startSchema = z.object({ planKey: z.string().max(40), petIds: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(20).optional() });
const start = asyncHandler(async (req, res) => {
  const body = startSchema.parse(req.body);
  res.status(201).json(await startRenewal(req.params.token, body));
});

// Admin: create a secure, shareable payment/renewal link for a membership (optionally emailing it to the member).
const createLink = asyncHandler(async (req, res) => {
  const { send } = z.object({ send: z.boolean().optional() }).parse(req.body || {});
  const ms = await Membership.findById(req.params.id);
  if (!ms) throw new AppError('Membership not found', 404);
  if (['refunded', 'pending'].includes(ms.status)) throw new AppError('A renewal link can\u2019t be created for this membership.', 409);
  const settings = await WebsiteSettings.get();
  const url = renewalUrl(settings, signRenewalToken(ms.id));
  await audit(req, send ? 'renewal.link.email' : 'renewal.link.create', 'Membership', ms.id, null, { send: Boolean(send) });
  if (send) await notify.renewalLinkSent({ membershipId: ms.id, url });
  res.status(201).json({ url, expiresInDays: LINK_DAYS, emailed: Boolean(send) });
});

module.exports = { info, start, createLink };
