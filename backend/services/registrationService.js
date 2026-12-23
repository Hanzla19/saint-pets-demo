const Member = require('../models/Member');
const Pet = require('../models/Pet');
const Membership = require('../models/Membership');
const MembershipPlan = require('../models/MembershipPlan');
const Payment = require('../models/Payment');
const Discount = require('../models/Discount');
const WebsiteSettings = require('../models/WebsiteSettings');
const AppError = require('../utils/AppError');
const { generateMemberId } = require('../utils/memberId');
const { computeQuote, amountDueNow } = require('./pricingService');
const { openCheckout, supersedePendingPayments } = require('./checkoutService');
const notify = require('./notifications');

const MIN_CHARGE_CENTS = 50; // Stripe minimum

async function createMemberRecord(owner) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await Member.create({ ...owner, memberId: generateMemberId() });
    } catch (e) {
      if (e.code !== 11000) throw e;
      if (e.keyPattern?.email) {
        const existing = await Member.findOne({ email: owner.email });
        if (existing) return existing; // concurrent double-submit
      }
      // else: Member ID collision, loop and regenerate
    }
  }
  throw new AppError('Could not create a member ID, please retry.', 500);
}

/**
 * Creates (or reuses) the pending member/pets/membership, prices it server-side,
 * and returns a Stripe Checkout URL. Nothing here activates anything: only a verified
 * webhook (or a server-side Stripe lookup) can do that.
 */
async function startRegistration({ owner, pets, planKey }) {
  const settings = await WebsiteSettings.get();
  if (!settings.billingModel || !settings.liveCheckoutEnabled) {
    throw new AppError('Registration is not open yet.', 409);
  }
  const plan = await MembershipPlan.findOne({ key: planKey, active: true });
  if (!plan) throw new AppError('Plan not found', 404);
  const discount = await Discount.findOne({ enabled: true });

  const quote = computeQuote({
    monthlyPriceCents: plan.monthlyPriceCents, durationMonths: plan.durationMonths, petCount: pets.length, discount,
  });
  const amountCents = amountDueNow(quote, settings.billingModel);
  if (amountCents < MIN_CHARGE_CENTS) throw new AppError('This order total is below the minimum chargeable amount.', 409);

  let member = await Member.findOne({ email: owner.email });
  if (member) {
    const hasActive = await Membership.exists({ member: member._id, status: 'active', endDate: { $gt: new Date() } });
    if (hasActive) throw new AppError('A membership already exists for this email. Please contact support.', 409);
  } else {
    member = await createMemberRecord(owner);
  }
  // Only never-paid (pending) records may be edited from the public form; paid members' data is never overwritten.
  if (member.status === 'pending') {
    member.set({ fullName: owner.fullName, phone: owner.phone, address: owner.address });
    await member.save();
  }

  // Reuse an abandoned pending membership rather than piling up duplicates.
  let membership = await Membership.findOne({ member: member._id, status: 'pending', renewalOf: null });
  if (membership) {
    await supersedePendingPayments(membership._id);
    for (const petId of membership.pets) {
      // Never delete a pet that any other membership still references.
      if (!(await Membership.exists({ pets: petId, _id: { $ne: membership._id } }))) await Pet.deleteOne({ _id: petId, member: member._id });
    }
  } else {
    membership = new Membership({ member: member._id });
  }
  const petDocs = await Pet.insertMany(pets.map((p) => ({ ...p, member: member._id })));
  membership.set({
    plan: plan._id, pets: petDocs.map((p) => p._id), durationMonths: plan.durationMonths,
    billingModel: settings.billingModel, status: 'pending',
    pricing: {
      petCount: quote.petCount, monthlyPriceCents: quote.monthlyPriceCents, subtotalMonthlyCents: quote.subtotalMonthlyCents,
      discountMonthlyCents: quote.discountMonthlyCents, monthlyTotalCents: quote.monthlyTotalCents,
      fullTermTotalCents: quote.fullTermTotalCents, discount: quote.discount,
    },
  });
  await membership.save();

  const payment = await Payment.create({ member: member._id, membership: membership._id, amountCents, status: 'pending', kind: 'initial' });

  const session = await openCheckout({ member, membership, payment, plan, quote, amountCents, settings });
  await notify.registrationStarted({ memberId: member.memberId });

  return { checkoutUrl: session.url, quote, amountDueNowCents: amountCents, billingModel: settings.billingModel };
}

module.exports = { startRegistration };
