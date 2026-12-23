const Payment = require('../models/Payment');
const AppError = require('../utils/AppError');
const { getStripe } = require('./stripeClient');
const { env } = require('../config/env');

/** Open (or re-open) Stripe sessions from an earlier attempt are expired so only one can ever be paid. */
async function supersedePendingPayments(membershipId) {
  const open = await Payment.find({ membership: membershipId, status: 'pending' });
  for (const p of open) {
    if (p.stripeCheckoutSessionId) { try { await getStripe().checkout.sessions.expire(p.stripeCheckoutSessionId); } catch { /* already expired or completed */ } }
    p.status = 'canceled';
    await p.save();
  }
}

/** Creates the Stripe Checkout Session for a pending membership + payment. Shared by new sign-ups and renewals. */
async function openCheckout({ member, membership, payment, plan, quote, amountCents, settings }) {
  const meta = { paymentId: String(payment._id), membershipId: String(membership._id), memberId: member.memberId };
  const productName = `${plan.name}${quote.petCount > 1 ? ` (${quote.petCount} pets)` : ''}${membership.renewalOf ? ' renewal' : ''}`;
  const base = (settings.siteUrl || env.publicSiteUrl).replace(/\/$/, '');
  const params = {
    client_reference_id: meta.paymentId, customer_email: member.email, metadata: meta,
    success_url: `${base}/registration/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/join?canceled=1`,
    expires_at: Math.floor(Date.now() / 1000) + 32 * 60,
  };
  if (settings.billingModel === 'upfront') {
    Object.assign(params, { mode: 'payment', customer_creation: 'always', payment_intent_data: { metadata: meta },
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: amountCents, product_data: { name: productName } } }] });
  } else {
    Object.assign(params, { mode: 'subscription', subscription_data: { metadata: meta },
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: amountCents, recurring: { interval: 'month' }, product_data: { name: productName } } }] });
  }
  let session;
  try { session = await getStripe().checkout.sessions.create(params, { idempotencyKey: `checkout-${meta.paymentId}` }); }
  catch (e) {
    payment.status = 'failed'; payment.failureReason = 'Could not create checkout session'; await payment.save();
    console.error('Stripe session creation failed:', e.message);
    throw new AppError('Payment service is unavailable. Please try again shortly.', 502);
  }
  payment.stripeCheckoutSessionId = session.id; await payment.save();
  return session;
}

module.exports = { openCheckout, supersedePendingPayments };
