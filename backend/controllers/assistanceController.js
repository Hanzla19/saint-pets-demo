const { z } = require('zod');
const AssistanceRequest = require('../models/AssistanceRequest');
const UploadedDocument = require('../models/UploadedDocument');
const Member = require('../models/Member');
const Pet = require('../models/Pet');
const Membership = require('../models/Membership');
const WebsiteSettings = require('../models/WebsiteSettings');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const audit = require('../utils/audit');
const { escapeRegex, paging, pageMeta } = require('../utils/query');
const { checkReuseEligibility } = require('../services/membershipService');
const { submitRequest } = require('../services/assistanceService');
const storage = require('../services/storage');
const notify = require('../services/notifications');

const STATUSES = AssistanceRequest.STATUSES;

/* ---------------- public ---------------- */
const submit = asyncHandler(async (req, res) => {
  const result = await submitRequest(req.body, req.files);
  res.status(201).json({ ...result, message: 'Request received. Our team will contact the clinic and follow up with you.' });
});

/* ---------------- admin ---------------- */
const listQuery = z.object({ status: z.enum(STATUSES).optional(), open: z.coerce.boolean().optional(), q: z.string().trim().max(100).optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional(), ...paging });

const list = asyncHandler(async (req, res) => {
  const p = listQuery.parse(req.query);
  const and = [];
  if (p.status) and.push({ status: p.status });
  if (p.open) and.push({ status: { $in: ['new', 'under_review', 'contacting_clinic'] } });
  if (p.from || p.to) and.push({ createdAt: { ...(p.from && { $gte: p.from }), ...(p.to && { $lte: new Date(p.to.getTime() + 86399999) }) } });
  if (p.q) {
    const r = new RegExp(escapeRegex(p.q), 'i');
    const [members, pets] = await Promise.all([Member.distinct('_id', { $or: [{ fullName: r }, { memberId: r }] }), Pet.distinct('_id', { name: r })]);
    and.push({ $or: [{ requestNumber: r }, { clinicName: r }, { member: { $in: members } }, { pet: { $in: pets } }] });
  }
  const filter = and.length ? { $and: and } : {};
  const [total, rows, counts] = await Promise.all([
    AssistanceRequest.countDocuments(filter),
    AssistanceRequest.find(filter).sort('-createdAt').skip((p.page - 1) * p.limit).limit(p.limit).populate('member', 'fullName memberId').populate('pet', 'name'),
    Promise.all(STATUSES.map(async (s) => [s, await AssistanceRequest.countDocuments({ status: s })])),
  ]);
  res.json({
    items: rows.map((r) => ({ id: r.id, requestNumber: r.requestNumber, member: r.member && { id: r.member.id, fullName: r.member.fullName, memberId: r.member.memberId }, pet: r.pet?.name, clinicName: r.clinicName, billAmountCents: r.billAmountCents, status: r.status, createdAt: r.createdAt, files: r.documents.length })),
    counts: Object.fromEntries(counts),
    ...pageMeta(total, p.page, p.limit),
  });
});

const detail = asyncHandler(async (req, res) => {
  const r = await AssistanceRequest.findById(req.params.id).populate('member', 'fullName memberId email phone').populate('pet', 'name animalType breed').populate('documents').populate('internalNotes.by', 'email').populate('history.by', 'email');
  if (!r) throw new AppError('Request not found', 404);
  const [membership, settings] = await Promise.all([Membership.findById(r.membership).populate('plan', 'name'), WebsiteSettings.get()]);
  const others = await AssistanceRequest.find({ member: r.member._id, _id: { $ne: r._id } }).sort('-createdAt').limit(5).select('requestNumber status createdAt clinicName');
  const last = await AssistanceRequest.findOne({ membership: r.membership, _id: { $ne: r._id }, status: { $in: ['approved', 'completed'] }, approvedAt: { $ne: null } }).sort('-approvedAt');
  res.json({
    id: r.id, requestNumber: r.requestNumber, status: r.status, createdAt: r.createdAt, resolvedAt: r.resolvedAt, approvedAt: r.approvedAt, resolution: r.resolution,
    member: r.member, pet: r.pet, clinic: { name: r.clinicName, address: r.clinicAddress, phone: r.clinicPhone }, billAmountCents: r.billAmountCents, description: r.description,
    membership: membership && { id: membership.id, plan: membership.plan?.name, status: membership.status, startDate: membership.startDate, endDate: membership.endDate },
    reuse: checkReuseEligibility({ lastUsedAt: last?.approvedAt, reuseWaitDays: settings.reuseWaitDays }),
    documents: r.documents.map((d) => ({ id: d.id, name: d.originalName, mimeType: d.mimeType, sizeBytes: d.sizeBytes, kind: d.kind })),
    notes: r.internalNotes.map((n) => ({ id: n.id, text: n.text, by: n.by?.email, at: n.at })),
    history: r.history.map((h) => ({ status: h.status, note: h.note, by: h.by?.email, at: h.at })),
    otherRequests: others.map((o) => ({ id: o.id, requestNumber: o.requestNumber, status: o.status, createdAt: o.createdAt, clinicName: o.clinicName })),
  });
});

const statusSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string().trim().max(1000).optional(),            // internal record of the decision
  memberMessage: z.string().trim().max(1000).optional(),   // optionally included in the email to the member
}).refine((d) => d.status !== 'rejected' || (d.note && d.note.length >= 3), { message: 'Add a note explaining the decision', path: ['note'] });

const setStatus = asyncHandler(async (req, res) => {
  const { status, note, memberMessage } = statusSchema.parse(req.body);
  const r = await AssistanceRequest.findById(req.params.id);
  if (!r) throw new AppError('Request not found', 404);
  if (r.status === status) throw new AppError(`This request is already "${status.replace('_', ' ')}".`, 409);
  const before = { status: r.status, approvedAt: r.approvedAt };
  const now = new Date();
  r.status = status;
  r.history.push({ status, by: req.admin._id, at: now, note });
  if (['approved', 'completed'].includes(status)) r.approvedAt = r.approvedAt || now; // starts the reuse-wait clock
  if (status === 'rejected') r.approvedAt = undefined;                                  // a rejection frees the membership
  if (['completed', 'rejected'].includes(status)) { r.resolvedAt = now; if (note) r.resolution = note; } else r.resolvedAt = undefined;
  await r.save();
  await audit(req, 'assistance.status', 'AssistanceRequest', r.id, before, { status, note });
  if (status !== 'new') await notify.assistanceStatusChanged({ requestId: r.id, memberMessage });
  res.json({ id: r.id, status: r.status });
});

const addNote = asyncHandler(async (req, res) => {
  const { text } = z.object({ text: z.string().trim().min(1, 'Write a note').max(2000) }).parse(req.body);
  const r = await AssistanceRequest.findById(req.params.id);
  if (!r) throw new AppError('Request not found', 404);
  r.internalNotes.push({ text, by: req.admin._id, at: new Date() });
  await r.save();
  await audit(req, 'assistance.note', 'AssistanceRequest', r.id, null, { text });
  res.status(201).json({ ok: true });
});

const patchSchema = z.object({
  clinicName: z.string().trim().min(1).max(150), clinicAddress: z.string().trim().min(1).max(300),
  clinicPhone: z.string().trim().regex(/^[0-9+()\-.\s]{7,20}$/), billAmountCents: z.number().int().positive(), resolution: z.string().trim().max(1000),
}).partial().strict();
const update = asyncHandler(async (req, res) => {
  const patch = patchSchema.parse(req.body);
  const r = await AssistanceRequest.findById(req.params.id);
  if (!r) throw new AppError('Request not found', 404);
  const before = r.toObject(); r.set(patch); await r.save();
  await audit(req, 'assistance.update', 'AssistanceRequest', r.id, before, r.toObject());
  res.json({ ok: true });
});

/** Streams a stored bill/photo to a signed-in admin only. Never served from a public folder. */
const downloadDocument = asyncHandler(async (req, res) => {
  const d = await UploadedDocument.findById(req.params.id);
  if (!d) throw new AppError('File not found', 404);
  const asDownload = req.query.download === '1';
  let stream;
  try { stream = await storage.open(d.storedName); } catch { throw new AppError('File not found', 404); }
  res.setHeader('Content-Type', d.mimeType);
  res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${d.originalName.replace(/[^\w.\- ]/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); // a PDF opened directly can't run scripts
  res.setHeader('X-Content-Type-Options', 'nosniff');
  stream.on('error', () => res.destroy());
  stream.pipe(res);
});

module.exports = { submit, list, detail, setStatus, addNote, update, downloadDocument };
