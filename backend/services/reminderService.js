const Membership = require('../models/Membership');
const WebsiteSettings = require('../models/WebsiteSettings');
const notify = require('./notifications');
const { signRenewalToken, renewalUrl } = require('./renewalService');

/**
 * Emails each member once when their active membership is within the configured window of ending.
 * Safe to run as often as you like: the "sent" mark is claimed atomically BEFORE sending, and is
 * released again if sending fails so the next run retries.
 */
async function sendExpiryReminders(now = new Date()) {
  const settings = await WebsiteSettings.get();
  if (!settings.expiryReminderDays) return { sent: 0, skipped: 0, failed: 0 };
  const horizon = new Date(now.getTime() + settings.expiryReminderDays * 86400000);
  const due = await Membership.find({ status: 'active', endDate: { $gt: now, $lte: horizon }, expiryReminderSentAt: null });
  const out = { sent: 0, skipped: 0, failed: 0 };
  for (const m of due) {
    const claimed = await Membership.findOneAndUpdate({ _id: m._id, expiryReminderSentAt: null }, { $set: { expiryReminderSentAt: now } });
    if (!claimed) continue;
    // Already renewed (a later term is active)? Nothing to remind about.
    const covered = await Membership.exists({ member: m.member, status: 'active', endDate: { $gt: m.endDate } });
    if (covered) { out.skipped += 1; continue; }
    try {
      await notify.expiryReminder({ membershipId: m.id, url: renewalUrl(settings, signRenewalToken(m.id)) });
      out.sent += 1;
    } catch (e) {
      await Membership.updateOne({ _id: m._id }, { $set: { expiryReminderSentAt: null } });
      console.error('Expiry reminder failed:', e.message); out.failed += 1;
    }
  }
  return out;
}
module.exports = { sendExpiryReminders };
