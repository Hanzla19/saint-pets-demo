const { z } = require('zod');
const Member = require('../models/Member');
const Pet = require('../models/Pet');
const Membership = require('../models/Membership');
const AssistanceRequest = require('../models/AssistanceRequest');
const UploadedDocument = require('../models/UploadedDocument');
const WebsiteSettings = require('../models/WebsiteSettings');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/query');
const { isValidMemberId } = require('../utils/memberId');
const { detectFileType } = require('../utils/fileType');
const { checkReuseEligibility } = require('./membershipService');
const storage = require('./storage');
const notify = require('./notifications');
const crypto = require('crypto');

const NOT_VERIFIED = 'We couldn\u2019t verify those membership details. Please check your Member ID, your name and your pet\u2019s name, or contact our support team.';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const requestNumber = () => `SR-${Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('')}`;

// Names are compared ignoring case, accents, punctuation and extra spaces.
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** "125.50", "$1,250", "125" -> integer cents. No upper price limit is applied (the business states none). */
function parseDollarsToCents(input) {
  const cleaned = String(input).trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

const fieldsSchema = z.object({
  memberId: z.string().trim().refine(isValidMemberId, 'Enter your Member ID, like SP-ABCDE-12345'),
  ownerName: z.string().trim().min(1, 'Enter the owner\u2019s name').max(120),
  petName: z.string().trim().min(1, 'Enter your pet\u2019s name').max(80),
  clinicName: z.string().trim().min(1, 'Enter the clinic name').max(150),
  clinicAddress: z.string().trim().min(1, 'Enter the clinic address').max(300),
  clinicPhone: z.string().trim().regex(/^[0-9+()\-.\s]{7,20}$/, 'Enter a valid clinic phone number'),
  billAmount: z.string().trim().min(1, 'Enter the bill amount'),
  description: z.string().trim().max(3000).optional().default(''),
});

async function submitRequest(rawFields, files) {
  const f = fieldsSchema.parse(rawFields);
  const billAmountCents = parseDollarsToCents(f.billAmount);
  if (!billAmountCents) throw new AppError('Validation failed', 422, [{ field: 'billAmount', message: 'Enter the bill amount in dollars, like 125.50' }]);

  const settings = await WebsiteSettings.get();
  const now = new Date();

  // --- 1. Verify the member: Member ID + owner name + pet name must all agree (generic error otherwise).
  const member = await Member.findOne({ memberId: f.memberId.toUpperCase() });
  if (!member || norm(member.fullName) !== norm(f.ownerName)) throw new AppError(NOT_VERIFIED, 422);
  const pets = await Pet.find({ member: member._id, active: { $ne: false }, name: new RegExp(`^${escapeRegex(f.petName)}$`, 'i') });
  if (!pets.length) throw new AppError(NOT_VERIFIED, 422);

  // --- 2. Eligibility: the pet must be in a currently active membership.
  const membership = await Membership.findOne({ member: member._id, pets: { $in: pets.map((p) => p._id) }, status: 'active', endDate: { $gt: now } }).sort('-endDate');
  if (!membership) throw new AppError('This membership isn\u2019t active right now, so we can\u2019t take a request online. Please contact our support team.', 409);
  const pet = pets.find((p) => membership.pets.some((id) => String(id) === String(p._id)));

  // --- 3. Reuse rule (configurable, default 30 days), based on the last approved or completed request.
  const last = await AssistanceRequest.findOne({ membership: membership._id, status: { $in: ['approved', 'completed'] }, approvedAt: { $ne: null } }).sort('-approvedAt');
  const reuse = checkReuseEligibility({ lastUsedAt: last?.approvedAt, reuseWaitDays: settings.reuseWaitDays }, now);
  if (!reuse.eligible) {
    const when = reuse.eligibleOn.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });
    throw new AppError(`This membership can be used again on ${when}. If you think this is a mistake, please contact our support team.`, 409, { eligibleOn: reuse.eligibleOn });
  }

  // --- 4. Validate every file by its real contents before storing anything.
  const bills = files?.bills || []; const extra = files?.documents || [];
  if (!bills.length) throw new AppError('Validation failed', 422, [{ field: 'bills', message: 'Attach at least one photo or PDF of the veterinary bill' }]);
  const checked = [...bills.map((file) => ({ file, kind: 'bill' })), ...extra.map((file) => ({ file, kind: 'supporting' }))].map(({ file, kind }) => {
    const type = detectFileType(file.buffer);
    if (!type) throw new AppError(`"${String(file.originalname).slice(0, 60)}" isn\u2019t a supported file. Please attach JPG, PNG, WebP, HEIC or PDF files.`, 422);
    return { file, kind, type };
  });

  // --- 5. Store files, then records. If anything fails, remove what was stored.
  const storedNames = [];
  try {
    const docs = [];
    for (const { file, kind, type } of checked) {
      const storedName = await storage.save(file.buffer, type.ext); storedNames.push(storedName);
      docs.push(await UploadedDocument.create({ member: member._id, originalName: String(file.originalname).replace(/[^\w.\- ]/g, '_').slice(0, 120), storedName, mimeType: type.mime, sizeBytes: file.size, kind }));
    }
    let request;
    for (let i = 0; i < 6 && !request; i++) {
      try {
        request = await AssistanceRequest.create({
          requestNumber: requestNumber(), member: member._id, membership: membership._id, pet: pet._id,
          clinicName: f.clinicName, clinicAddress: f.clinicAddress, clinicPhone: f.clinicPhone, billAmountCents, description: f.description,
          documents: docs.map((d) => d._id), status: 'new', history: [{ status: 'new', note: 'Submitted by member' }],
        });
      } catch (e) { if (e.code !== 11000 || !e.keyPattern?.requestNumber) throw e; }
    }
    if (!request) throw new AppError('Could not create your request, please retry.', 500);
    await UploadedDocument.updateMany({ _id: { $in: docs.map((d) => d._id) } }, { $set: { request: request._id } });
    await notify.assistanceSubmitted({ requestId: request.id });
    return { requestNumber: request.requestNumber };
  } catch (e) {
    await Promise.all(storedNames.map(storage.remove));
    await UploadedDocument.deleteMany({ storedName: { $in: storedNames } });
    throw e;
  }
}

module.exports = { submitRequest, parseDollarsToCents };
