const Payment = require('../models/Payment');
const Membership = require('../models/Membership');
const Member = require('../models/Member');
const { computeEndDate, syncMemberStatus } = require('./membershipService');
const { getStripe } = require('./stripeClient');
const notify = require('./notifications');

const idOf = (v) => (v && typeof v === 'object' ? v.id : v) || undefined;

const recomputeMemberStatus = (memberId) => syncMemberStatus(memberId);

/** Idempotent: safe to run any number of times for the same paid membership. */
async function activateMembership(membershipId, paidAt) {
  const m = await Membership.findById(membershipId);
  if (!m || ['active', 'refunded', 'expired'].includes(m.status)) return { membership: m, changed: false };
  if (!m.startDate) m.startDate = paidAt || new Date(); // renewals preset this to the previous term's end
  if (!m.endDate) m.endDate = computeEndDate(m.startDate, m.durationMonths);
  m.status = 'active';
  await m.save();
  await Member.updateOne({ _id: m.member }, { $set: { status: 'active' } });
  return { membership: m, changed: true };
}

async function scheduleSubscriptionEnd(membership, subscriptionId, billingStart) {
  if (membership.subscriptionCancelScheduled) return;
  // Stop billing one day before N months of billing have passed, so the customer is never charged an extra month.
  // Measured from when billing began (not the term start), so early renewals are billed exactly N times.
  const cancelAt = Math.floor((computeEndDate(billingStart, membership.durationMonths).getTime() - 86400000) / 1000);
  await getStripe().subscriptions.update(subscriptionId, { cancel_at: cancelAt });
  membership.subscriptionCancelScheduled = true;
  await membership.save();
}

/**
 * Settles a Checkout Session. Called from verified webhooks, and from the status endpoint
 * after the session has been re-fetched from Stripe server-side. Never from client-supplied data.
 */
async function settleCheckoutSession(session, eventId = 'reconcile') {
  const payment = await Payment.findOne({ stripeCheckoutSessionId: session.id });
  if (!payment) { console.warn('Checkout session without payment record:', session.id); return { status: 'unknown' }; }
  if (!['paid', 'no_payment_required'].includes(session.payment_status)) return { status: 'awaiting' };

  const set = { status: 'succeeded', paidAt: new Date() };
  if (idOf(session.payment_intent)) set.stripePaymentIntentId = idOf(session.payment_intent);
  if (idOf(session.invoice)) set.stripeInvoiceId = idOf(session.invoice);
  if (session.amount_total != null && session.amount_total !== payment.amountCents) {
    set.reviewNote = `Amount mismatch: expected ${payment.amountCents}, Stripe charged ${session.amount_total}`;
    console.error(set.reviewNote, payment.id);
  }
  // Atomic transition: exactly one delivery/caller gets modifiedCount === 1.
  const res = await Payment.updateOne(
    { _id: payment._id, status: { $in: ['pending', 'failed', 'canceled'] } },
    { $set: set, $addToSet: { processedEventIds: eventId } },
  );
  const fresh = await Payment.findById(payment._id);
  if (fresh.status !== 'succeeded') return { status: fresh.status }; // e.g. refunded before this event arrived

  const { membership, changed } = await activateMembership(fresh.membership, fresh.paidAt);
  if (idOf(session.customer)) await Member.updateOne({ _id: fresh.member }, { $set: { stripeCustomerId: idOf(session.customer) } });
  if (membership && session.mode === 'subscription' && idOf(session.subscription)) {
    if (!membership.stripeSubscriptionId) { membership.stripeSubscriptionId = idOf(session.subscription); await membership.save(); }
    await scheduleSubscriptionEnd(membership, membership.stripeSubscriptionId, fresh.paidAt); // throws -> webhook 500 -> Stripe retries
  }
  if (res.modifiedCount === 1) await notify.paymentSucceeded({ paymentId: fresh.id });
  if (changed) await notify.membershipActivated({ membershipId: membership.id });
  return { status: 'succeeded' };
}

async function handleInvoice(invoice, paid, eventId) {
  if (invoice.billing_reason === 'subscription_create') return; // first invoice handled via the Checkout Session
  const subId = idOf(invoice.subscription);
  const membership = subId && await Membership.findOne({ stripeSubscriptionId: subId });
  if (!membership) throw new Error(`No membership for subscription ${subId}; Stripe will retry`);
  // A re-delivered "paid" event must change nothing: no new paidAt, no second receipt email.
  if (paid) { const ex = await Payment.findOne({ stripeInvoiceId: invoice.id }).select('status'); if (ex?.status === 'succeeded') return; }
  const set = paid
    ? { status: 'succeeded', amountCents: invoice.amount_paid, paidAt: new Date(), ...(idOf(invoice.payment_intent) && { stripePaymentIntentId: idOf(invoice.payment_intent) }) }
    : { status: 'failed', amountCents: invoice.amount_due, failureReason: 'Recurring payment failed' };
  const filter = { stripeInvoiceId: invoice.id };
  // A paid invoice may follow an earlier failed attempt; never downgrade a succeeded payment.
  if (!paid) filter.status = { $ne: 'succeeded' };
  let changed = false;
  try {
    const r = await Payment.updateOne(filter, { $set: set, $addToSet: { processedEventIds: eventId },
      $setOnInsert: { member: membership.member, membership: membership._id, kind: 'recurring', currency: 'usd', method: 'card' } }, { upsert: true });
    changed = r.modifiedCount > 0 || r.upsertedCount > 0;
  } catch (e) { if (e.code !== 11000) throw e; }
  if (paid && changed) { const row = await Payment.findOne({ stripeInvoiceId: invoice.id }); if (row) await notify.paymentSucceeded({ paymentId: row.id }); }
  if (paid) {
    if (membership.status === 'past_due') { membership.status = 'active'; await membership.save(); }
  } else if (membership.status === 'active') {
    membership.status = 'past_due'; await membership.save();
    await notify.paymentFailed({ membershipId: membership.id });
  }
}

async function handleRefund(charge, eventId) {
  let payment = charge.payment_intent && await Payment.findOne({ stripePaymentIntentId: idOf(charge.payment_intent) });
  if (!payment && charge.invoice) payment = await Payment.findOne({ stripeInvoiceId: idOf(charge.invoice) });
  if (!payment) { console.warn('Refund for unknown payment', charge.id); return; }
  const status = charge.amount_refunded >= payment.amountCents ? 'refunded' : 'partially_refunded';
  await Payment.updateOne({ _id: payment._id }, { $set: { status, refundedCents: charge.amount_refunded }, $addToSet: { processedEventIds: eventId } });
  if (status === 'refunded' && payment.kind === 'initial') {
    const m = await Membership.findOneAndUpdate({ _id: payment.membership, status: { $ne: 'refunded' } }, { $set: { status: 'refunded' } }, { new: true });
    if (m?.stripeSubscriptionId) { try { await getStripe().subscriptions.cancel(m.stripeSubscriptionId); } catch { /* already canceled */ } }
    await recomputeMemberStatus(payment.member);
  }
}

async function handleStripeEvent(event) {
  const obj = event.data.object;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return settleCheckoutSession(obj, event.id);
    case 'checkout.session.async_payment_failed':
      await Payment.updateOne({ stripeCheckoutSessionId: obj.id, status: 'pending' }, { $set: { status: 'failed', failureReason: 'Payment failed' } });
      return notify.paymentFailed({ sessionId: obj.id });
    case 'checkout.session.expired':
      return void await Payment.updateOne({ stripeCheckoutSessionId: obj.id, status: 'pending' }, { $set: { status: 'canceled' } });
    case 'payment_intent.payment_failed':
      if (obj.metadata?.paymentId) {
        await Payment.updateOne({ _id: obj.metadata.paymentId, status: 'pending' }, { $set: { failureReason: obj.last_payment_error?.message || 'Card payment failed' } });
      }
      return notify.paymentFailed({ paymentId: obj.metadata?.paymentId });
    case 'invoice.paid': return handleInvoice(obj, true, event.id);
    case 'invoice.payment_failed': return handleInvoice(obj, false, event.id);
    case 'charge.refunded': return handleRefund(obj, event.id);
    case 'customer.subscription.deleted': {
      const m = await Membership.findOne({ stripeSubscriptionId: obj.id });
      // Ending on schedule at term end is normal; an early cancellation (e.g. unpaid) is not.
      if (m && m.status === 'active' && m.endDate && Date.now() < m.endDate.getTime() - 2 * 86400000) {
        m.status = 'cancelled'; m.renewalStatus = 'cancelled'; await m.save();
        await recomputeMemberStatus(m.member);
      }
      return;
    }
    default: return; // ignored event types still get a 200
  }
}

module.exports = { handleStripeEvent, settleCheckoutSession, activateMembership };
