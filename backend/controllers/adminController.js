const { z } = require('zod');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const Member = require('../models/Member');
const Pet = require('../models/Pet');
const Membership = require('../models/Membership');
const MembershipPlan = require('../models/MembershipPlan');
const Payment = require('../models/Payment');
const Discount = require('../models/Discount');
const WebsiteSettings = require('../models/WebsiteSettings');
const AuditLog = require('../models/AuditLog');
const Admin = require('../models/Admin');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const audit = require('../utils/audit');
const { toCsv } = require('../utils/csv');
const { escapeRegex, paging, pageMeta } = require('../utils/query');
const { countConfirmedMembers, computeEndDate, syncMemberStatus, expireOverdueMemberships } = require('../services/membershipService');
const { getStripe } = require('../services/stripeClient');
const AssistanceRequest = require('../models/AssistanceRequest');
const { env } = require('../config/env');

const effStatus = (m, now = new Date()) => (m.status === 'active' && m.endDate && m.endDate <= now ? 'expired' : m.status);
const rx = (s) => new RegExp(escapeRegex(s.trim()), 'i');

/** Mongo filter for memberships by "effective" status (an active membership past its end date counts as expired). */
function membershipStatusFilter(status, now = new Date()) {
  if (status === 'expired') return { $or: [{ status: 'expired' }, { status: 'active', endDate: { $lte: now } }] };
  if (status === 'active') return { status: 'active', endDate: { $gt: now } };
  return { status };
}
const STATUSES = ['pending', 'active', 'past_due', 'expired', 'cancelled', 'refunded'];

/* ------------------------------------------------------------------ dashboard */
const stats = asyncHandler(async (req, res) => {
  const now = new Date();
  const settings = await WebsiteSettings.get();
  const paidMatch = { status: { $in: ['succeeded', 'partially_refunded'] } };
  const sumOf = async (match, field) => (await Payment.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: `$${field}` } } }]))[0]?.total || 0;
  const [totalMembers, active, expired, pending, totalPets, paidCount, paidGross, paidRefunded, allRefunded, confirmed, openRequests, recentMembers, recentPayments] = await Promise.all([
    Member.countDocuments(),
    Membership.countDocuments(membershipStatusFilter('active', now)),
    Membership.countDocuments(membershipStatusFilter('expired', now)),
    Membership.countDocuments({ status: 'pending' }),
    Pet.countDocuments(),
    Payment.countDocuments(paidMatch), sumOf(paidMatch, 'amountCents'), sumOf(paidMatch, 'refundedCents'), sumOf({}, 'refundedCents'),
    countConfirmedMembers(Membership, now, settings.countMode),
    AssistanceRequest.countDocuments({ status: { $in: ['new', 'under_review', 'contacting_clinic'] } }),
    Member.find().sort('-createdAt').limit(8),
    Payment.find().sort('-createdAt').limit(8).populate('member', 'fullName memberId'),
  ]);
  const latest = await Membership.find({ member: { $in: recentMembers.map((m) => m._id) } }).sort('-createdAt').populate('plan', 'name');
  const latestBy = new Map(); latest.forEach((m) => { if (!latestBy.has(String(m.member))) latestBy.set(String(m.member), m); });
  res.json({
    totals: { members: totalMembers, activeMemberships: active, expiredMemberships: expired, pendingMemberships: pending, pets: totalPets, successfulPayments: paidCount, revenueCents: paidGross - paidRefunded, refundedCents: allRefunded, openRequests },
    target: { confirmed, target: settings.membershipTarget, remaining: Math.max(settings.membershipTarget - confirmed, 0), percent: Math.min(100, Math.round((confirmed / settings.membershipTarget) * 1000) / 10), countMode: settings.countMode },
    recentRegistrations: recentMembers.map((m) => { const ms = latestBy.get(String(m._id)); return { id: m.id, fullName: m.fullName, memberId: m.memberId, createdAt: m.createdAt, plan: ms?.plan?.name || null, status: ms ? effStatus(ms, now) : m.status }; }),
    recentPayments: recentPayments.map((p) => ({ id: p.id, amountCents: p.amountCents, status: p.status, createdAt: p.createdAt, memberName: p.member?.fullName, memberId: p.member?.memberId })),
  });
});

/* ------------------------------------------------------------------ members */
const memberQuery = z.object({
  q: z.string().trim().max(100).optional(), city: z.string().trim().max(80).optional(), state: z.string().trim().max(50).optional(),
  zip: z.string().trim().max(10).optional(), status: z.enum(STATUSES).optional(),
  sort: z.enum(['createdAt', '-createdAt', 'fullName', '-fullName']).default('-createdAt'), ...paging,
});

async function buildMemberFilter(p) {
  const and = [];
  if (p.q) {
    const r = rx(p.q);
    const byPet = await Pet.distinct('member', { name: r });
    and.push({ $or: [{ fullName: r }, { memberId: r }, { email: r }, { _id: { $in: byPet } }] });
  }
  if (p.city) and.push({ 'address.city': rx(p.city) });
  if (p.state) and.push({ 'address.state': new RegExp(`^${escapeRegex(p.state)}$`, 'i') });
  if (p.zip) and.push({ 'address.zip': new RegExp(`^${escapeRegex(p.zip)}`) });
  if (p.status) and.push({ _id: { $in: await Membership.distinct('member', membershipStatusFilter(p.status)) } });
  return and.length ? { $and: and } : {};
}

async function decorateMembers(members) {
  const ids = members.map((m) => m._id); const now = new Date();
  const [pets, memberships] = await Promise.all([
    Pet.find({ member: { $in: ids } }).sort('createdAt'),
    Membership.find({ member: { $in: ids } }).sort('-createdAt').populate('plan', 'name key'),
  ]);
  return members.map((m) => {
    const ms = memberships.find((x) => String(x.member) === String(m._id));
    return {
      id: m.id, memberId: m.memberId, fullName: m.fullName, email: m.email, phone: m.phone, address: m.address, status: m.status, createdAt: m.createdAt,
      pets: pets.filter((p) => String(p.member) === String(m._id)).map((p) => ({ id: p.id, name: p.name, animalType: p.animalType })),
      membership: ms ? { id: ms.id, plan: ms.plan?.name, durationMonths: ms.durationMonths, status: effStatus(ms, now), endDate: ms.endDate } : null,
    };
  });
}

const listMembers = asyncHandler(async (req, res) => {
  const p = memberQuery.parse(req.query);
  const filter = await buildMemberFilter(p);
  const [total, rows] = await Promise.all([Member.countDocuments(filter), Member.find(filter).sort(p.sort).skip((p.page - 1) * p.limit).limit(p.limit)]);
  res.json({ items: await decorateMembers(rows), ...pageMeta(total, p.page, p.limit) });
});

const exportMembers = asyncHandler(async (req, res) => {
  const p = memberQuery.parse({ ...req.query, page: 1, limit: 100 });
  const rows = await Member.find(await buildMemberFilter(p)).sort(p.sort).limit(20000);
  const items = await decorateMembers(rows);
  const csv = toCsv(
    ['Member ID', 'Owner name', 'Email', 'Phone', 'City', 'State', 'ZIP', 'Pets', 'Plan', 'Membership status', 'Membership ends', 'Registered'],
    items.map((m) => [m.memberId, m.fullName, m.email, m.phone, m.address?.city, m.address?.state, m.address?.zip, m.pets.map((x) => x.name).join('; '), m.membership?.plan, m.membership?.status || m.status, m.membership?.endDate ? new Date(m.membership.endDate).toISOString().slice(0, 10) : '', m.createdAt.toISOString().slice(0, 10)]),
  );
  await audit(req, 'members.export', 'Member', '', null, { rows: items.length, filters: { ...p, page: undefined, limit: undefined } });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="saint-pets-members-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

const getMember = asyncHandler(async (req, res) => {
  const m = await Member.findById(req.params.id);
  if (!m) throw new AppError('Member not found', 404);
  const [pets, memberships, payments] = await Promise.all([
    Pet.find({ member: m._id }).sort('createdAt'),
    Membership.find({ member: m._id }).sort('-createdAt').populate('plan', 'name').populate('pets', 'name'),
    Payment.find({ member: m._id }).sort('-createdAt'),
  ]);
  const now = new Date();
  res.json({
    member: m,
    pets,
    memberships: memberships.map((x) => ({ ...x.toObject(), effectiveStatus: effStatus(x, now) })),
    payments,
  });
});

const memberPatch = z.object({
  fullName: z.string().trim().min(1).max(120), email: z.string().trim().toLowerCase().email().max(200),
  phone: z.string().trim().regex(/^[0-9+()\-.\s]{7,20}$/),
  address: z.object({ line1: z.string().trim().max(200), city: z.string().trim().min(1).max(80), state: z.string().trim().min(1).max(50), zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/) }).partial(),
  adminNotes: z.string().max(2000),
}).partial().strict();

const updateMember = asyncHandler(async (req, res) => {
  const patch = memberPatch.parse(req.body);
  const m = await Member.findById(req.params.id);
  if (!m) throw new AppError('Member not found', 404);
  if (patch.email && patch.email !== m.email && await Member.exists({ email: patch.email, _id: { $ne: m._id } })) {
    throw new AppError('Another member already uses that email address.', 409);
  }
  const before = m.toObject();
  const { address, ...rest } = patch;
  m.set(rest);
  if (address) m.address = { ...before.address, ...address };
  await m.save();
  await audit(req, 'member.update', 'Member', m.id, before, m.toObject());
  res.json(m);
});

/* ------------------------------------------------------------------ pets */
const petQuery = z.object({ q: z.string().trim().max(100).optional(), ...paging });
const listPets = asyncHandler(async (req, res) => {
  const p = petQuery.parse(req.query);
  const and = [];
  if (p.q) {
    const r = rx(p.q);
    const owners = await Member.distinct('_id', { $or: [{ fullName: r }, { memberId: r }] });
    and.push({ $or: [{ name: r }, { animalType: r }, { breed: r }, { member: { $in: owners } }] });
  }
  const filter = and.length ? { $and: and } : {};
  const [total, pets] = await Promise.all([Pet.countDocuments(filter), Pet.find(filter).sort('-createdAt').skip((p.page - 1) * p.limit).limit(p.limit).populate('member', 'fullName memberId')]);
  const ms = await Membership.find({ pets: { $in: pets.map((x) => x._id) } }).populate('plan', 'name');
  const now = new Date();
  res.json({
    items: pets.map((x) => ({ ...x.toObject(), id: x.id, memberships: ms.filter((m) => m.pets.some((id) => String(id) === String(x._id))).map((m) => ({ id: m.id, plan: m.plan?.name, status: effStatus(m, now) })) })),
    ...pageMeta(total, p.page, p.limit),
  });
});

const petPatch = z.object({ name: z.string().trim().min(1).max(80), animalType: z.string().trim().min(1).max(60), breed: z.string().trim().max(80), age: z.string().trim().max(40), active: z.boolean() }).partial().strict();
const updatePet = asyncHandler(async (req, res) => {
  const patch = petPatch.parse(req.body);
  const pet = await Pet.findById(req.params.id);
  if (!pet) throw new AppError('Pet not found', 404);
  const before = pet.toObject(); pet.set(patch); await pet.save();
  await audit(req, 'pet.update', 'Pet', pet.id, before, pet.toObject());
  res.json(pet);
});
const deletePet = asyncHandler(async (req, res) => {
  const pet = await Pet.findById(req.params.id);
  if (!pet) throw new AppError('Pet not found', 404);
  const inUse = await Membership.exists({ pets: pet._id, status: { $in: ['active', 'past_due'] } });
  if (inUse) throw new AppError('This pet is part of a current membership and can\u2019t be deleted. End or edit the membership first.', 409);
  await Membership.updateMany({ pets: pet._id }, { $pull: { pets: pet._id } });
  await pet.deleteOne();
  await audit(req, 'pet.delete', 'Pet', pet.id, pet.toObject(), null);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ memberships */
const membershipQuery = z.object({
  status: z.enum(STATUSES).optional(), plan: z.string().max(40).optional(), q: z.string().trim().max(100).optional(),
  expiringInDays: z.coerce.number().int().min(1).max(365).optional(), billing: z.enum(['monthly', 'upfront']).optional(), ...paging,
});
const listMemberships = asyncHandler(async (req, res) => {
  const p = membershipQuery.parse(req.query); const now = new Date();
  const and = [];
  if (p.status) and.push(membershipStatusFilter(p.status, now));
  if (p.expiringInDays) and.push({ status: 'active', endDate: { $gt: now, $lte: new Date(now.getTime() + p.expiringInDays * 86400000) } });
  if (p.billing) and.push({ billingModel: p.billing });
  if (p.plan) { const plan = await MembershipPlan.findOne({ key: p.plan }); and.push({ plan: plan?._id || null }); }
  if (p.q) { const r = rx(p.q); and.push({ member: { $in: await Member.distinct('_id', { $or: [{ fullName: r }, { memberId: r }] }) } }); }
  const filter = and.length ? { $and: and } : {};
  const sort = p.expiringInDays ? 'endDate' : '-createdAt';
  const [total, rows] = await Promise.all([Membership.countDocuments(filter), Membership.find(filter).sort(sort).skip((p.page - 1) * p.limit).limit(p.limit).populate('member', 'fullName memberId').populate('plan', 'name key').populate('pets', 'name')]);
  res.json({
    items: rows.map((m) => ({
      id: m.id, member: m.member ? { id: m.member.id, fullName: m.member.fullName, memberId: m.member.memberId } : null, plan: m.plan?.name, durationMonths: m.durationMonths,
      pets: m.pets.map((x) => x.name), status: effStatus(m, now), storedStatus: m.status, billingModel: m.billingModel, renewalStatus: m.renewalStatus,
      billingStatus: m.status === 'past_due' ? 'Payment overdue' : m.status === 'pending' ? 'Awaiting payment' : m.billingModel === 'monthly' ? (m.stripeSubscriptionId ? 'Subscription active' : 'No subscription') : 'Paid in full',
      startDate: m.startDate, endDate: m.endDate, daysLeft: m.endDate ? Math.ceil((m.endDate - now) / 86400000) : null,
      discount: m.pricing?.discount?.name || null,
    })),
    ...pageMeta(total, p.page, p.limit),
  });
});

const membershipPatch = z.object({
  status: z.enum(['active', 'expired', 'cancelled', 'past_due']).optional(),
  endDate: z.coerce.date().optional(),
  reason: z.string().trim().min(5, 'Give a reason of at least 5 characters').max(500),
}).refine((d) => d.status || d.endDate, { message: 'Provide a status or an end date', path: ['status'] });

const updateMembership = asyncHandler(async (req, res) => {
  const { status, endDate, reason } = membershipPatch.parse(req.body);
  const m = await Membership.findById(req.params.id);
  if (!m) throw new AppError('Membership not found', 404);
  if (m.status === 'refunded') throw new AppError('Refunded memberships can\u2019t be changed.', 409);
  const before = m.toObject();

  if (status === 'cancelled' && m.stripeSubscriptionId && m.status !== 'cancelled') {
    try { await getStripe().subscriptions.cancel(m.stripeSubscriptionId); }
    catch (e) { if (e?.statusCode !== 404 && e?.code !== 'resource_missing') throw new AppError('Could not cancel the Stripe subscription, so the membership was not changed. Try again or cancel it in Stripe.', 502); }
  }
  if (status) m.status = status;
  if (status === 'cancelled') m.renewalStatus = 'cancelled';
  if (!m.startDate && (status === 'active' || endDate)) m.startDate = new Date();
  if (endDate) m.endDate = endDate;
  else if (status === 'active' && !m.endDate) m.endDate = computeEndDate(m.startDate, m.durationMonths);
  if (m.endDate && m.startDate && m.endDate <= m.startDate) throw new AppError('The end date must be after the start date.', 422);
  if (m.status === 'active' && m.endDate <= new Date()) throw new AppError('This membership has already passed its end date. Set a future end date to reactivate it.', 409);
  await m.save();
  await syncMemberStatus(m.member);
  await audit(req, status ? 'membership.status.manual' : 'membership.endDate.manual', 'Membership', m.id, { status: before.status, endDate: before.endDate }, { status: m.status, endDate: m.endDate, reason });
  res.json(m);
});

const runExpiry = asyncHandler(async (req, res) => {
  const r = await expireOverdueMemberships();
  await audit(req, 'memberships.expire', 'Membership', '', null, r);
  res.json(r);
});

/* ------------------------------------------------------------------ payments */
const paymentQuery = z.object({
  status: z.enum(['pending', 'succeeded', 'failed', 'canceled', 'refunded', 'partially_refunded']).optional(), kind: z.enum(['initial', 'recurring']).optional(),
  q: z.string().trim().max(100).optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional(), ...paging,
});
const listPayments = asyncHandler(async (req, res) => {
  const p = paymentQuery.parse(req.query);
  const and = [];
  if (p.status) and.push({ status: p.status });
  if (p.kind) and.push({ kind: p.kind });
  if (p.from || p.to) and.push({ createdAt: { ...(p.from && { $gte: p.from }), ...(p.to && { $lte: new Date(p.to.getTime() + 86399999) }) } });
  if (p.q) {
    const r = rx(p.q);
    const members = await Member.distinct('_id', { $or: [{ fullName: r }, { memberId: r }, { email: r }] });
    and.push({ $or: [{ member: { $in: members } }, { stripePaymentIntentId: p.q }, { stripeCheckoutSessionId: p.q }, { stripeInvoiceId: p.q }] });
  }
  const filter = and.length ? { $and: and } : {};
  const [total, rows, cents, counts] = await Promise.all([
    Payment.countDocuments(filter), Payment.find(filter).sort('-createdAt').skip((p.page - 1) * p.limit).limit(p.limit).populate('member', 'fullName memberId'),
    Payment.aggregate([{ $match: filter }, { $group: { _id: '$status', cents: { $sum: '$amountCents' } } }]),
    Payment.aggregate([{ $match: filter }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.json({
    items: rows.map((x) => ({
      id: x.id, member: x.member ? { id: x.member.id, fullName: x.member.fullName, memberId: x.member.memberId } : null, amountCents: x.amountCents, refundedCents: x.refundedCents,
      status: x.status, kind: x.kind, method: x.method, date: x.paidAt || x.createdAt, reference: x.stripePaymentIntentId || x.stripeInvoiceId || x.stripeCheckoutSessionId || null,
      failureReason: x.failureReason, reviewNote: x.reviewNote,
    })),
    summary: Object.fromEntries(counts.map((c) => [c._id, { count: c.n, cents: cents.find((x) => x._id === c._id)?.cents || 0 }])),
    ...pageMeta(total, p.page, p.limit),
  });
});

/* ------------------------------------------------------------------ discounts: where they were applied */
const appliedDiscounts = asyncHandler(async (req, res) => {
  const p = z.object(paging).parse(req.query);
  const filter = { 'pricing.discount': { $ne: null }, status: { $ne: 'pending' } };
  const [total, rows, perMonth] = await Promise.all([
    Membership.countDocuments(filter),
    Membership.find(filter).sort('-createdAt').skip((p.page - 1) * p.limit).limit(p.limit).populate('member', 'fullName memberId').populate('plan', 'name'),
    Membership.aggregate([{ $match: filter }, { $group: { _id: null, perMonth: { $sum: '$pricing.discountMonthlyCents' } } }]),
  ]);
  res.json({
    items: rows.map((m) => ({ id: m.id, member: m.member && { id: m.member.id, fullName: m.member.fullName, memberId: m.member.memberId }, plan: m.plan?.name, discount: m.pricing.discount?.name, petCount: m.pricing.petCount, discountMonthlyCents: m.pricing.discountMonthlyCents, discountTermCents: (m.pricing.discountMonthlyCents || 0) * m.durationMonths, date: m.createdAt })),
    summary: { memberships: total, discountPerMonthCents: perMonth[0]?.perMonth || 0 },
    ...pageMeta(total, p.page, p.limit),
  });
});

/* ------------------------------------------------------------------ QR code */
async function qrTarget() {
  const s = await WebsiteSettings.get();
  const base = (s.siteUrl || env.publicSiteUrl || '').replace(/\/$/, '');
  const url = `${base}/join?src=qr`;
  let warning = null;
  try {
    const u = new URL(url);
    if (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(u.hostname) || u.hostname.endsWith('.local')) warning = 'This QR code points to a local address. Set your real website address in Settings before printing it.';
    else if (u.protocol !== 'https:') warning = 'This address is not secure (https). Use your https website address before printing.';
  } catch { warning = 'The website address is not valid. Set it in Settings.'; }
  return { url, warning };
}
const qrInfo = asyncHandler(async (req, res) => res.json(await qrTarget()));
const qrSchema = z.object({ format: z.enum(['png', 'svg']).default('png'), size: z.coerce.number().int().min(256).max(2048).default(1024), download: z.coerce.boolean().default(false) });
const qrImage = asyncHandler(async (req, res) => {
  const { format, size, download } = qrSchema.parse(req.query);
  const { url } = await qrTarget();
  // Dark forest green on white keeps strong contrast so every phone camera can read it.
  const opts = { errorCorrectionLevel: 'H', margin: 2, color: { dark: '#123C32', light: '#FFFFFF' } };
  if (download) res.setHeader('Content-Disposition', `attachment; filename="saint-pets-qr.${format}"`);
  res.setHeader('Cache-Control', 'no-store');
  if (format === 'svg') { res.type('image/svg+xml').send(await QRCode.toString(url, { ...opts, type: 'svg' })); return; }
  res.type('image/png').send(await QRCode.toBuffer(url, { ...opts, width: size }));
});

/* ------------------------------------------------------------------ audit log + password */
const auditList = asyncHandler(async (req, res) => {
  const p = z.object({ action: z.string().trim().max(60).optional(), ...paging }).parse(req.query);
  const filter = p.action ? { action: new RegExp(`^${escapeRegex(p.action)}`) } : {};
  const [total, rows] = await Promise.all([AuditLog.countDocuments(filter), AuditLog.find(filter).sort('-createdAt').skip((p.page - 1) * p.limit).limit(p.limit).populate('admin', 'email')]);
  res.json({ items: rows.map((a) => ({ id: a.id, action: a.action, entityType: a.entityType, entityId: a.entityId, admin: a.admin?.email, createdAt: a.createdAt, before: a.before, after: a.after })), ...pageMeta(total, p.page, p.limit) });
});

const passwordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(12, 'Use at least 12 characters').max(200) });
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = passwordSchema.parse(req.body);
  const admin = await Admin.findById(req.admin._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) throw new AppError('Your current password is incorrect.', 403);
  if (currentPassword === newPassword) throw new AppError('Choose a password you haven\u2019t used before.', 422);
  admin.passwordHash = await bcrypt.hash(newPassword, 12); await admin.save();
  await audit(req, 'admin.password.change', 'Admin', admin.id);
  res.json({ ok: true });
});

module.exports = { stats, listMembers, exportMembers, getMember, updateMember, listPets, updatePet, deletePet, listMemberships, updateMembership, runExpiry, listPayments, appliedDiscounts, qrInfo, qrImage, auditList, changePassword };
