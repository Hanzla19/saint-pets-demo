const { z } = require('zod');
const Payment = require('../models/Payment');
const Membership = require('../models/Membership');
const Member = require('../models/Member');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Stripe, getStripe } = require('../services/stripeClient');
const { env } = require('../config/env');
const { startRegistration } = require('../services/registrationService');
const { handleStripeEvent, settleCheckoutSession } = require('../services/paymentService');

const clean = (max) => z.string().trim().min(1).max(max);
const registerSchema = z.object({
  owner: z.object({
    fullName: clean(120),
    email: z.string().trim().toLowerCase().email().max(200),
    phone: z.string().trim().regex(/^[0-9+()\-.\s]{7,20}$/, 'Enter a valid phone number'),
    address: z.object({
      line1: z.string().trim().max(200).optional(),
      city: clean(80),
      state: clean(50),
      zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, 'Enter a valid ZIP code'),
    }),
  }),
  pets: z.array(z.object({
    name: clean(80), animalType: clean(60),
    breed: z.string().trim().max(80).optional(), age: z.string().trim().max(40).optional(),
  })).min(1).max(20),
  planKey: z.string().max(40),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms' }) }),
});

const register = asyncHandler(async (req, res) => {
  const { owner, pets, planKey } = registerSchema.parse(req.body);
  res.status(201).json(await startRegistration({ owner, pets, planKey }));
});

const statusSchema = z.object({ session_id: z.string().regex(/^cs_(test|live)_[A-Za-z0-9]{10,}$/) });

// Source of truth is our database (updated by verified webhooks). If the webhook is slow, we re-ask
// Stripe server-side; we never trust anything the browser claims about payment.
const registrationStatus = asyncHandler(async (req, res) => {
  const { session_id } = statusSchema.parse(req.query);
  let payment = await Payment.findOne({ stripeCheckoutSessionId: session_id });
  if (!payment) throw new AppError('Registration not found', 404);
  if (payment.status === 'pending' && env.stripeSecretKey) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(session_id);
      await settleCheckoutSession(session, 'reconcile');
      payment = await Payment.findById(payment._id);
    } catch (e) { console.error('Reconcile failed:', e.message); }
  }
  const membership = await Membership.findById(payment.membership).populate('plan', 'name');
  const confirmed = payment.status === 'succeeded' && membership?.status === 'active';
  const member = confirmed ? await Member.findById(payment.member).select('memberId') : null;
  res.json({
    renewal: Boolean(membership?.renewalOf),
    status: confirmed ? 'confirmed' : payment.status === 'pending' ? 'pending' : payment.status,
    ...(confirmed && { memberId: member.memberId, planName: membership.plan.name, startDate: membership.startDate, endDate: membership.endDate }),
  });
});

// Mounted with express.raw() BEFORE express.json(): the signature is computed over the exact raw bytes.
const stripeWebhook = async (req, res) => {
  let event;
  try {
    if (!env.stripeWebhookSecret) throw new Error('Webhook secret not configured');
    event = Stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], env.stripeWebhookSecret);
  } catch (e) {
    return res.status(400).json({ error: 'Invalid signature' });
  }
  try {
    await handleStripeEvent(event);
    res.json({ received: true });
  } catch (e) {
    console.error(`Webhook ${event.type} ${event.id} failed:`, e.message);
    res.status(500).json({ error: 'Processing failed' }); // Stripe will retry
  }
};

module.exports = { register, registrationStatus, stripeWebhook, registerSchema };
