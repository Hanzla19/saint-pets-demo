const { z } = require('zod');
const WebsiteSettings = require('../models/WebsiteSettings');
const MembershipPlan = require('../models/MembershipPlan');
const Discount = require('../models/Discount');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const audit = require('../utils/audit');

const settingsSchema = z.object({
  businessName: z.string().max(100),
  businessDescription: z.string().max(1000),
  supportPhone: z.string().max(30),
  smsNumber: z.string().max(30),
  supportEmail: z.union([z.string().email(), z.literal('')]),
  businessAddress: z.string().max(200),
  siteUrl: z.union([z.literal(''), z.string().url().max(200).refine((u) => /^https?:\/\//i.test(u), 'Must start with http:// or https://')]),
  announcement: z.string().max(300),
  membershipTarget: z.number().int().min(1).max(1000000),
  countMode: z.enum(['unique_owners', 'paid_memberships']),
  billingModel: z.enum(['monthly', 'upfront']).nullable(),
  liveCheckoutEnabled: z.boolean(),
  reuseWaitDays: z.number().int().min(0).max(365),
  expiryReminderDays: z.number().int().min(0).max(90),
  notifyEmail: z.union([z.string().email(), z.literal('')]),
  assistancePercent: z.number().min(0).max(100),
}).partial().strict();

const planSchema = z.object({
  name: z.string().max(80), monthlyPriceCents: z.number().int().min(1).max(1000000),
  features: z.array(z.string().max(200)).max(20), active: z.boolean(),
}).partial().strict();

const discountSchema = z.object({
  name: z.string().min(1).max(80), enabled: z.boolean(), type: z.enum(['percent', 'fixed']),
  value: z.number().min(0), minPets: z.number().int().min(2).max(20),
  appliesTo: z.enum(['additional_pets', 'all_pets']),
}).refine((d) => !(d.type === 'percent' && d.value > 100), { message: 'Percent cannot exceed 100', path: ['value'] });

const getSettings = asyncHandler(async (req, res) => res.json(await WebsiteSettings.get()));

const updateSettings = asyncHandler(async (req, res) => {
  const patch = settingsSchema.parse(req.body);
  const s = await WebsiteSettings.get();
  const before = s.toObject();
  if (patch.liveCheckoutEnabled && !(patch.billingModel ?? s.billingModel)) {
    throw new AppError('Choose a billing model before enabling checkout.', 409);
  }
  s.set(patch);
  await s.save();
  await audit(req, 'settings.update', 'WebsiteSettings', s.id, before, s.toObject());
  res.json(s);
});

const listPlans = asyncHandler(async (req, res) => res.json(await MembershipPlan.find().sort('sortOrder')));
const updatePlan = asyncHandler(async (req, res) => {
  const patch = planSchema.parse(req.body);
  const plan = await MembershipPlan.findById(req.params.id);
  if (!plan) throw new AppError('Plan not found', 404);
  const before = plan.toObject();
  plan.set(patch); await plan.save();
  await audit(req, 'plan.update', 'MembershipPlan', plan.id, before, plan.toObject());
  res.json(plan);
});

const listDiscounts = asyncHandler(async (req, res) => res.json(await Discount.find().sort('-createdAt')));
const createDiscount = asyncHandler(async (req, res) => {
  const data = discountSchema.parse(req.body);
  const d = await Discount.create(data);
  if (d.enabled) await Discount.updateMany({ _id: { $ne: d._id }, enabled: true }, { $set: { enabled: false } });
  await audit(req, 'discount.create', 'Discount', d.id, null, d.toObject());
  res.status(201).json(d);
});
const updateDiscount = asyncHandler(async (req, res) => {
  const d = await Discount.findById(req.params.id);
  if (!d) throw new AppError('Discount not found', 404);
  const data = discountSchema.parse({ ...d.toObject(), ...req.body, _id: undefined });
  const before = d.toObject();
  d.set(data); await d.save();
  if (d.enabled) await Discount.updateMany({ _id: { $ne: d._id }, enabled: true }, { $set: { enabled: false } });
  await audit(req, 'discount.update', 'Discount', d.id, before, d.toObject());
  res.json(d);
});

module.exports = { getSettings, updateSettings, listPlans, updatePlan, listDiscounts, createDiscount, updateDiscount };
