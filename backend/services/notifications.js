const WebsiteSettings = require('../models/WebsiteSettings');
const Member = require('../models/Member');
const Membership = require('../models/Membership');
const Payment = require('../models/Payment');
const AssistanceRequest = require('../models/AssistanceRequest');
const { env } = require('../config/env');
const email = require('./email');
const T = require('./emailTemplates');

const pending = new Set();
/** Fire-and-forget so a slow mail server can never hold up a Stripe webhook; failures are logged, never thrown. */
function fire(label, fn) {
  const job = Promise.resolve().then(fn).catch((e) => console.error(`[notify:${label}] failed:`, e.message)).finally(() => pending.delete(job));
  pending.add(job);
}
const flush = async () => { while (pending.size) await Promise.all([...pending]); };

const siteBase = (s) => (s.siteUrl || env.publicSiteUrl || '').replace(/\/$/, '');
const adminTo = (s) => s.notifyEmail || s.supportEmail || env.adminNotifyEmail || null;
const send = async (s, to, tpl) => { if (to) await email.sendMail({ to, ...tpl, replyTo: s.supportEmail || undefined }); };

async function welcome({ membershipId }) {
  const [s, ms] = await Promise.all([WebsiteSettings.get(), Membership.findById(membershipId).populate('plan', 'name').populate('pets', 'name')]);
  if (!ms) return;
  const member = await Member.findById(ms.member);
  const pay = await Payment.findOne({ membership: ms._id, kind: 'initial' }).sort('-createdAt');
  await send(s, member.email, T.welcome(s, { firstName: member.fullName.split(' ')[0], memberId: member.memberId, planName: ms.plan?.name, petNames: ms.pets.map((p) => p.name).join(', '), startDate: ms.startDate, endDate: ms.endDate, amountCents: pay?.amountCents, renewal: Boolean(ms.renewalOf) }));
}

async function receipt({ paymentId }) {
  const p = await Payment.findById(paymentId);
  if (!p || p.kind !== 'recurring') return; // the first payment is covered by the welcome email
  const [s, member] = await Promise.all([WebsiteSettings.get(), Member.findById(p.member)]);
  await send(s, member.email, T.receipt(s, { memberId: member.memberId, amountCents: p.amountCents, paidAt: p.paidAt || p.createdAt }));
}

async function failed({ membershipId, sessionId }) {
  // Card declines during checkout are shown to the customer on Stripe's page, so no email for those.
  let ms = membershipId && await Membership.findById(membershipId);
  if (!ms && sessionId) { const p = await Payment.findOne({ stripeCheckoutSessionId: sessionId }); ms = p && await Membership.findById(p.membership); }
  if (!ms) return;
  const [s, member] = await Promise.all([WebsiteSettings.get(), Member.findById(ms.member)]);
  await send(s, member.email, T.paymentFailed(s, { memberId: member.memberId }));
}

async function assistanceReceived({ requestId }) {
  const r = await AssistanceRequest.findById(requestId).populate('member', 'fullName memberId email').populate('pet', 'name');
  if (!r) return;
  const s = await WebsiteSettings.get();
  const d = { requestNumber: r.requestNumber, petName: r.pet?.name, clinicName: r.clinicName, clinicPhone: r.clinicPhone, billAmountCents: r.billAmountCents, ownerName: r.member.fullName, memberId: r.member.memberId, fileCount: r.documents.length, adminUrl: `${siteBase(s)}/admin/requests/${r.id}` };
  await send(s, r.member.email, T.assistanceReceived(s, d));
  await send(s, adminTo(s), T.assistanceAlert(s, d));
}

async function assistanceStatus({ requestId, memberMessage }) {
  const r = await AssistanceRequest.findById(requestId).populate('member', 'email').populate('pet', 'name');
  if (!r) return;
  const s = await WebsiteSettings.get();
  await send(s, r.member.email, T.assistanceStatus(s, { requestNumber: r.requestNumber, status: r.status, petName: r.pet?.name, memberMessage }));
}

async function renewalLink({ membershipId, url }) {
  const ms = await Membership.findById(membershipId);
  const [s, member] = await Promise.all([WebsiteSettings.get(), Member.findById(ms.member)]);
  await send(s, member.email, T.renewalLink(s, { memberId: member.memberId, renewalUrl: url }));
}

/** Awaitable (not fire-and-forget): the reminder job needs to know if sending failed so it can retry. */
async function expiryReminder({ membershipId, url }) {
  const ms = await Membership.findById(membershipId).populate('plan', 'name');
  const [s, member] = await Promise.all([WebsiteSettings.get(), Member.findById(ms.member)]);
  await send(s, member.email, T.expiryReminder(s, { memberId: member.memberId, planName: ms.plan?.name, endDate: ms.endDate, renewalUrl: url }));
}

module.exports = {
  flush, expiryReminder,
  registrationStarted: async () => {},
  paymentSucceeded: async (p) => fire('receipt', () => receipt(p)),
  membershipActivated: async (p) => fire('welcome', () => welcome(p)),
  paymentFailed: async (p) => fire('failed', () => failed(p)),
  assistanceSubmitted: async (p) => fire('assistance-received', () => assistanceReceived(p)),
  assistanceStatusChanged: async (p) => fire('assistance-status', () => assistanceStatus(p)),
  renewalLinkSent: async (p) => fire('renewal-link', () => renewalLink(p)),
};
