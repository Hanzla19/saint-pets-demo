const jwt = require('jsonwebtoken');
const Member = require('../models/Member');
const Pet = require('../models/Pet');
const Membership = require('../models/Membership');
const MembershipPlan = require('../models/MembershipPlan');
const Payment = require('../models/Payment');
const Discount = require('../models/Discount');
const WebsiteSettings = require('../models/WebsiteSettings');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
const { computeQuote, amountDueNow } = require('./pricingService');
const { openCheckout, supersedePendingPayments } = require('./checkoutService');

// A different signing key from admin sessions, plus a purpose claim: an admin cookie can never act as a renewal link.
const key = () => `${env.jwtSecret}:renewal-link`;
const LINK_DAYS = 30;

function signRenewalToken(membershipId) {
  return jwt.sign({ sub: String(membershipId), purpose: 'renew' }, key(), { expiresIn: `${LINK_DAYS}d` });
}
function renewalUrl(settings, token) {
  return `${(settings.siteUrl || env.publicSiteUrl).replace(/\/$/, '')}/renew/${token}`;
}
function readToken(token) {
  try {
    const p = jwt.verify(token, key());
    if (p.purpose !== 'renew') throw new Error('wrong purpose');
    return p;
  } catch (e) {
    if (e.name === 'TokenExpiredError') throw new AppError('This renewal link has expired. Please contact support for a new one.', 410);
    throw new AppError('This renewal link isn\u2019t valid.', 404);
  }
}

async function load(token) {
  const { sub } = readToken(token);
  const prev = await Membership.findById(sub).populate('plan', 'name key durationMonths');
  if (!prev) throw new AppError('This renewal link isn\u2019t valid.', 404);
  if (['refunded', 'pending'].includes(prev.status)) throw new AppError('This membership can\u2019t be renewed with this link. Please contact support.', 409);
  const member = await Member.findById(prev.member);
  const alreadyRenewed = await Membership.exists({ member: prev.member, status: 'active', renewalOf: prev._id });
  if (alreadyRenewed) throw new AppError('This membership has already been renewed. Thank you!', 409);
  return { prev, member };
}

/** What the renewal page shows. Contains no contact details beyond what the link holder already knows. */
async function renewalInfo(token) {
  const { prev, member } = await load(token);
  const [pets, plans, discount, settings] = await Promise.all([
    Pet.find({ _id: { $in: prev.pets }, active: { $ne: false } }),
    MembershipPlan.find({ active: true }).sort('sortOrder'),
    Discount.findOne({ enabled: true, value: { $gt: 0 } }),
    WebsiteSettings.get(),
  ]);
  const now = new Date();
  return {
    firstName: member.fullName.split(' ')[0],
    current: { plan: prev.plan?.name, durationMonths: prev.durationMonths, endDate: prev.endDate, status: prev.status === 'active' && prev.endDate <= now ? 'expired' : prev.status },
    pets: pets.map((p) => ({ id: p.id, name: p.name, animalType: p.animalType })),
    defaultPlanKey: prev.plan?.key,
    plans: plans.map((p) => ({ key: p.key, name: p.name, durationMonths: p.durationMonths, monthlyPriceCents: p.monthlyPriceCents })),
    discount: discount ? { type: discount.type, value: discount.value, minPets: discount.minPets, appliesTo: discount.appliesTo } : null,
    billingModel: settings.billingModel, checkoutOpen: Boolean(settings.billingModel && settings.liveCheckoutEnabled),
  };
}

async function startRenewal(token, { planKey, petIds }) {
  const { prev, member } = await load(token);
  const settings = await WebsiteSettings.get();
  if (!settings.billingModel || !settings.liveCheckoutEnabled) throw new AppError('Renewals aren\u2019t open yet.', 409);
  const plan = await MembershipPlan.findOne({ key: planKey, active: true });
  if (!plan) throw new AppError('Plan not found', 404);

  const eligible = await Pet.find({ _id: { $in: prev.pets }, active: { $ne: false } });
  const chosen = petIds?.length ? eligible.filter((p) => petIds.includes(p.id)) : eligible;
  if (!chosen.length || (petIds?.length && chosen.length !== new Set(petIds).size)) throw new AppError('Choose at least one of your registered pets.', 422);

  const discount = await Discount.findOne({ enabled: true });
  const quote = computeQuote({ monthlyPriceCents: plan.monthlyPriceCents, durationMonths: plan.durationMonths, petCount: chosen.length, discount });
  const amountCents = amountDueNow(quote, settings.billingModel);
  if (amountCents < 50) throw new AppError('This order total is below the minimum chargeable amount.', 409);

  // Renewing while still covered extends the membership: the new term starts when the current one ends.
  const now = new Date();
  const startDate = prev.status === 'active' && prev.endDate > now ? prev.endDate : undefined;

  let membership = await Membership.findOne({ member: member._id, status: 'pending', renewalOf: prev._id });
  if (membership) await supersedePendingPayments(membership._id); else membership = new Membership({ member: member._id });
  membership.set({
    plan: plan._id, pets: chosen.map((p) => p._id), durationMonths: plan.durationMonths, billingModel: settings.billingModel, status: 'pending',
    renewalOf: prev._id, startDate, endDate: undefined,
    pricing: { petCount: quote.petCount, monthlyPriceCents: quote.monthlyPriceCents, subtotalMonthlyCents: quote.subtotalMonthlyCents, discountMonthlyCents: quote.discountMonthlyCents, monthlyTotalCents: quote.monthlyTotalCents, fullTermTotalCents: quote.fullTermTotalCents, discount: quote.discount },
  });
  await membership.save();
  const payment = await Payment.create({ member: member._id, membership: membership._id, amountCents, status: 'pending', kind: 'initial' });
  const session = await openCheckout({ member, membership, payment, plan, quote, amountCents, settings });
  return { checkoutUrl: session.url, quote, amountDueNowCents: amountCents, billingModel: settings.billingModel };
}

module.exports = { signRenewalToken, renewalUrl, renewalInfo, startRenewal, LINK_DAYS };
