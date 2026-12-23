const { z } = require('zod');
const WebsiteSettings = require('../models/WebsiteSettings');
const MembershipPlan = require('../models/MembershipPlan');
const Membership = require('../models/Membership');
const Discount = require('../models/Discount');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { computeQuote, amountDueNow } = require('../services/pricingService');
const { countConfirmedMembers } = require('../services/membershipService');

const getSettings = asyncHandler(async (req, res) => {
  const s = await WebsiteSettings.get();
  // Public-safe subset only.
  res.json({
    businessName: s.businessName, businessDescription: s.businessDescription,
    supportPhone: s.supportPhone, smsNumber: s.smsNumber, supportEmail: s.supportEmail,
    businessAddress: s.businessAddress, announcement: s.announcement,
    assistancePercent: s.assistancePercent, reuseWaitDays: s.reuseWaitDays,
    billingModel: s.billingModel, checkoutOpen: Boolean(s.billingModel && s.liveCheckoutEnabled),
  });
});

const getPlans = asyncHandler(async (req, res) => {
  const [plans, discount, s] = await Promise.all([
    MembershipPlan.find({ active: true }).sort('sortOrder'),
    Discount.findOne({ enabled: true, value: { $gt: 0 } }),
    WebsiteSettings.get(),
  ]);
  res.json({
    billingModel: s.billingModel,
    multiPetDiscount: discount ? { name: discount.name, type: discount.type, value: discount.value, minPets: discount.minPets, appliesTo: discount.appliesTo } : null,
    plans: plans.map((p) => ({
      key: p.key, name: p.name, durationMonths: p.durationMonths, monthlyPriceCents: p.monthlyPriceCents,
      fullTermPriceCents: p.monthlyPriceCents * p.durationMonths, features: p.features,
    })),
  });
});

const getMemberCount = asyncHandler(async (req, res) => {
  const s = await WebsiteSettings.get();
  const confirmed = await countConfirmedMembers(Membership, new Date(), s.countMode);
  const target = s.membershipTarget;
  res.json({
    confirmed, target, remaining: Math.max(target - confirmed, 0),
    percent: Math.min(100, Math.round((confirmed / target) * 1000) / 10),
    reached: confirmed >= target, countMode: s.countMode,
  });
});

const quoteSchema = z.object({ planKey: z.string().max(40), petCount: z.number().int().min(1).max(20) });
const getQuote = asyncHandler(async (req, res) => {
  const { planKey, petCount } = quoteSchema.parse(req.body);
  const [plan, discount, s] = await Promise.all([
    MembershipPlan.findOne({ key: planKey, active: true }),
    Discount.findOne({ enabled: true }),
    WebsiteSettings.get(),
  ]);
  if (!plan) throw new AppError('Plan not found', 404);
  const quote = computeQuote({ monthlyPriceCents: plan.monthlyPriceCents, durationMonths: plan.durationMonths, petCount, discount });
  res.json({ quote, billingModel: s.billingModel, amountDueNowCents: s.billingModel ? amountDueNow(quote, s.billingModel) : null });
});

module.exports = { getSettings, getPlans, getMemberCount, getQuote, quoteSchema };
