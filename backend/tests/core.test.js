const test = require('node:test');
const assert = require('node:assert/strict');
const { computeQuote, amountDueNow } = require('../services/pricingService');
const { addMonths, computeEndDate, isMembershipActive, checkReuseEligibility } = require('../services/membershipService');
const { generateMemberId, isValidMemberId } = require('../utils/memberId');

const base = { monthlyPriceCents: 3999 };

test('plan full-term prices match the brief', () => {
  assert.equal(computeQuote({ ...base, durationMonths: 3, petCount: 1 }).fullTermTotalCents, 11997);
  assert.equal(computeQuote({ ...base, durationMonths: 6, petCount: 1 }).fullTermTotalCents, 23994);
  assert.equal(computeQuote({ ...base, durationMonths: 12, petCount: 1 }).fullTermTotalCents, 47988);
});

test('no discount when disabled or not configured (nothing invented)', () => {
  const q = computeQuote({ ...base, durationMonths: 3, petCount: 3, discount: { enabled: false, value: 10, type: 'percent' } });
  assert.equal(q.discountMonthlyCents, 0);
  assert.equal(computeQuote({ ...base, durationMonths: 3, petCount: 3 }).monthlyTotalCents, 3999 * 3);
});

test('percent discount on additional pets, with minPets threshold', () => {
  const d = { enabled: true, type: 'percent', value: 10, minPets: 2, appliesTo: 'additional_pets', name: 'x' };
  assert.equal(computeQuote({ ...base, durationMonths: 3, petCount: 1, discount: d }).discountMonthlyCents, 0);
  const q = computeQuote({ ...base, durationMonths: 3, petCount: 3, discount: d });
  assert.equal(q.discountMonthlyCents, Math.round(3999 * 2 * 0.1));
  assert.equal(q.fullTermTotalCents, q.monthlyTotalCents * 3);
});

test('fixed discount scales with term and never goes below zero', () => {
  const d = { enabled: true, type: 'fixed', value: 500, minPets: 2, appliesTo: 'all_pets' };
  const q = computeQuote({ ...base, durationMonths: 6, petCount: 2, discount: d });
  assert.equal(q.fullTermDiscountCents, 3000);
  const big = computeQuote({ ...base, durationMonths: 3, petCount: 2, discount: { ...d, value: 999999 } });
  assert.equal(big.monthlyTotalCents, 0);
});

test('amountDueNow follows billing model and refuses when unset', () => {
  const q = computeQuote({ ...base, durationMonths: 3, petCount: 1 });
  assert.equal(amountDueNow(q, 'monthly'), 3999);
  assert.equal(amountDueNow(q, 'upfront'), 11997);
  assert.throws(() => amountDueNow(q, null), /not configured/);
});

test('invalid inputs rejected', () => {
  assert.throws(() => computeQuote({ ...base, durationMonths: 3, petCount: 0 }));
  assert.throws(() => computeQuote({ ...base, durationMonths: 3, petCount: 1.5 }));
});

test('addMonths clamps to month end and handles year rollover', () => {
  assert.equal(addMonths('2025-01-31T00:00:00Z', 1).toISOString().slice(0, 10), '2025-02-28');
  assert.equal(addMonths('2024-01-31T00:00:00Z', 1).toISOString().slice(0, 10), '2024-02-29');
  assert.equal(computeEndDate('2025-10-15T00:00:00Z', 3).toISOString().slice(0, 10), '2026-01-15');
  assert.equal(computeEndDate('2025-03-10T00:00:00Z', 12).toISOString().slice(0, 10), '2026-03-10');
});

test('membership active only while unexpired', () => {
  const now = new Date('2026-01-01');
  assert.equal(isMembershipActive({ status: 'active', endDate: '2026-06-01' }, now), true);
  assert.equal(isMembershipActive({ status: 'active', endDate: '2025-12-31' }, now), false);
  assert.equal(isMembershipActive({ status: 'pending', endDate: '2026-06-01' }, now), false);
});

test('30-day reuse rule is configurable', () => {
  const last = '2026-01-01T00:00:00Z';
  assert.equal(checkReuseEligibility({ lastUsedAt: last, reuseWaitDays: 30 }, new Date('2026-01-30T00:00:00Z')).eligible, false);
  assert.equal(checkReuseEligibility({ lastUsedAt: last, reuseWaitDays: 30 }, new Date('2026-01-31T00:00:00Z')).eligible, true);
  assert.equal(checkReuseEligibility({ lastUsedAt: last, reuseWaitDays: 14 }, new Date('2026-01-15T00:00:00Z')).eligible, true);
  assert.equal(checkReuseEligibility({ lastUsedAt: null, reuseWaitDays: 30 }).eligible, true);
});

test('member IDs are well-formed and unique across many draws', () => {
  const seen = new Set();
  for (let i = 0; i < 20000; i++) {
    const id = generateMemberId();
    assert.ok(isValidMemberId(id), id);
    seen.add(id);
  }
  assert.equal(seen.size, 20000);
  assert.equal(isValidMemberId('SP-0OIL1-AAAAA'), false);
});
