/** Add calendar months in UTC, clamping to month end (Jan 31 + 1 month = Feb 28/29). */
function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

function computeEndDate(startDate, durationMonths) {
  return addMonths(startDate, durationMonths);
}

/** Active = status active AND not past endDate. */
function isMembershipActive(m, now = new Date()) {
  return m.status === 'active' && m.endDate && new Date(m.endDate) > now;
}

/**
 * Configurable reuse rule (default 30 days, from WebsiteSettings.reuseWaitDays).
 * lastUsedAt = date of the last approved/completed assistance on this membership.
 */
function checkReuseEligibility({ lastUsedAt, reuseWaitDays }, now = new Date()) {
  if (!lastUsedAt) return { eligible: true, eligibleOn: null };
  const eligibleOn = new Date(new Date(lastUsedAt).getTime() + reuseWaitDays * 86400000);
  return { eligible: now >= eligibleOn, eligibleOn };
}

/**
 * Member counter. Memberships only become "active" from a verified Stripe webhook (or an audited
 * manual change), so pending/failed/abandoned/refunded registrations never count.
 *  - "unique_owners" (default): distinct owners with at least one active, unexpired membership.
 *  - "paid_memberships": every active, unexpired membership (an owner with two counts twice).
 */
async function countConfirmedMembers(Membership, now = new Date(), mode = 'unique_owners') {
  const match = { status: 'active', endDate: { $gt: now } };
  if (mode === 'paid_memberships') return Membership.countDocuments(match);
  const rows = await Membership.aggregate([{ $match: match }, { $group: { _id: '$member' } }, { $count: 'n' }]);
  return rows[0]?.n || 0;
}

/** Keeps Member.status consistent with their memberships (active if any unexpired active membership). */
async function syncMemberStatus(memberId, now = new Date()) {
  const Membership = require('../models/Membership');
  const Member = require('../models/Member');
  const active = await Membership.exists({ member: memberId, status: 'active', endDate: { $gt: now } });
  if (active) await Member.updateOne({ _id: memberId }, { $set: { status: 'active' } });
  else await Member.updateOne({ _id: memberId, status: 'active' }, { $set: { status: 'inactive' } });
}

/** Marks memberships past their end date as expired. Safe to run repeatedly. */
async function expireOverdueMemberships(now = new Date()) {
  const Membership = require('../models/Membership');
  const due = await Membership.find({ status: { $in: ['active', 'past_due'] }, endDate: { $lte: now } }).select('_id member');
  if (!due.length) return { expired: 0 };
  await Membership.updateMany({ _id: { $in: due.map((d) => d._id) } }, { $set: { status: 'expired' } });
  for (const memberId of new Set(due.map((d) => String(d.member)))) await syncMemberStatus(memberId, now);
  return { expired: due.length };
}

module.exports = { syncMemberStatus, expireOverdueMemberships, addMonths, computeEndDate, isMembershipActive, checkReuseEligibility, countConfirmedMembers };
