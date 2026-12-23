const AppError = require('../utils/AppError');

/**
 * All money is integer cents.
 * ASSUMPTION (needs client confirmation): the $39.99/month rate is charged PER PET.
 * Discount rules are 100% configurable and default to disabled with value 0 (nothing invented).
 *
 * discount = { enabled, type: 'percent'|'fixed', value, minPets, appliesTo: 'additional_pets'|'all_pets' }
 *  - percent: value is 0-100, applied to the eligible pets' monthly base.
 *  - fixed:   value is cents taken off EACH MONTH (scaled by term for upfront), never below zero.
 */
function computeQuote({ monthlyPriceCents, durationMonths, petCount, discount }) {
  for (const [k, v] of Object.entries({ monthlyPriceCents, durationMonths, petCount })) {
    if (!Number.isInteger(v) || v <= 0) throw new AppError(`Invalid ${k}`, 400);
  }

  const baseMonthly = monthlyPriceCents * petCount;
  let discountMonthly = 0;
  let applied = null;

  if (discount && discount.enabled && discount.value > 0 && petCount >= (discount.minPets || 2)) {
    const eligiblePets = discount.appliesTo === 'all_pets' ? petCount : petCount - 1;
    if (discount.type === 'percent') {
      discountMonthly = Math.round((monthlyPriceCents * eligiblePets * discount.value) / 100);
    } else {
      discountMonthly = discount.value;
    }
    discountMonthly = Math.min(Math.max(discountMonthly, 0), baseMonthly);
    if (discountMonthly > 0) {
      applied = {
        id: discount._id || discount.id || null,
        name: discount.name,
        type: discount.type,
        value: discount.value,
        minPets: discount.minPets,
        appliesTo: discount.appliesTo,
      };
    }
  }

  const monthlyTotal = baseMonthly - discountMonthly;
  return {
    petCount,
    durationMonths,
    monthlyPriceCents,
    subtotalMonthlyCents: baseMonthly,
    discountMonthlyCents: discountMonthly,
    monthlyTotalCents: monthlyTotal,
    fullTermSubtotalCents: baseMonthly * durationMonths,
    fullTermDiscountCents: discountMonthly * durationMonths,
    fullTermTotalCents: monthlyTotal * durationMonths,
    discount: applied,
  };
}

/** What Stripe would charge now for the chosen billing model. */
function amountDueNow(quote, billingModel) {
  if (billingModel === 'monthly') return quote.monthlyTotalCents;
  if (billingModel === 'upfront') return quote.fullTermTotalCents;
  throw new AppError('Billing model is not configured by the administrator yet.', 409);
}

module.exports = { computeQuote, amountDueNow };
