/** Plain, brand-coloured transactional emails. Every dynamic value is HTML-escaped. Nothing here invents policy. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (c) => `$${((c || 0) / 100).toFixed(2)}`;
const date = (d) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });

function supportLine(s) {
  const bits = [];
  if (s.supportPhone) bits.push(`call ${s.supportPhone}`);
  if (s.smsNumber || s.supportPhone) bits.push(`text ${s.smsNumber || s.supportPhone}`);
  return bits.length ? `Our team is here 24/7: ${bits.join(' or ')}.` : 'Our team is here 24/7.';
}

function layout(s, heading, paragraphs, { button, details } = {}) {
  const p = paragraphs.map((t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#202824">${t}</p>`).join('');
  const rows = (details || []).map(([k, v]) => `<tr><td style="padding:6px 0;color:#46514B;font-size:14px;width:40%">${esc(k)}</td><td style="padding:6px 0;font-size:15px;font-weight:600;color:#123C32">${esc(v)}</td></tr>`).join('');
  const btn = button ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="background:#123C32;color:#F8F5EC;padding:14px 28px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${esc(button.label)}</a></p>` : '';
  return `<!doctype html><html><body style="margin:0;background:#EFEADA;padding:24px 12px;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#F8F5EC;border-radius:20px;overflow:hidden">
<tr><td style="background:#123C32;padding:22px 28px;color:#D6B56D;font-size:22px;font-weight:700">${esc(s.businessName || 'Saint Pets')}</td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 18px;font-size:24px;color:#123C32">${esc(heading)}</h1>${p}
${rows ? `<table role="presentation" width="100%" style="margin:8px 0 8px;border-top:1px solid #B7CDB7;border-bottom:1px solid #B7CDB7">${rows}</table>` : ''}${btn}
<p style="margin:20px 0 0;font-size:14px;color:#46514B">${esc(supportLine(s))}</p></td></tr>
<tr><td style="background:#0B2A22;padding:16px 28px;color:#B7CDB7;font-size:13px">ALL ANIMALS WELCOME! &middot; ${esc(s.businessAddress || 'San Diego, California')}</td></tr></table></body></html>`;
}
const textOf = (s, heading, lines, details, link) => [heading, '', ...lines, ...(details?.length ? ['', ...details.map(([k, v]) => `${k}: ${v}`)] : []), ...(link ? ['', `${link.label}: ${link.url}`] : []), '', supportLine(s), 'ALL ANIMALS WELCOME!'].join('\n');
const make = (s, subject, heading, lines, { details, button } = {}) => ({ subject, html: layout(s, heading, lines.map(esc), { details, button }), text: textOf(s, heading, lines, details, button) });

module.exports = {
  esc, money, date,
  welcome: (s, d) => make(s, d.renewal ? 'Your Saint Pets membership is renewed' : 'Welcome to Saint Pets: your membership is active',
    d.renewal ? 'Your membership is renewed' : `Welcome to Saint Pets, ${d.firstName}!`,
    [d.renewal ? 'Thank you. Your payment is confirmed and your membership has been renewed.' : 'Your payment is confirmed and your membership is active. Keep your Member ID handy: our team will ask for it when you need help.',
      'When your pet needs care, visit any veterinarian, then call or text us with your Member ID, pet name and owner name.'],
    { details: [['Member ID', d.memberId], ['Plan', d.planName], ['Pets', d.petNames], ['Active from', date(d.startDate)], ['Active until', date(d.endDate)], ['Amount paid', money(d.amountCents)]] }),
  receipt: (s, d) => make(s, 'Saint Pets payment received', 'Payment received', ['Thank you. We received your monthly membership payment.'], { details: [['Member ID', d.memberId], ['Amount', money(d.amountCents)], ['Date', date(d.paidAt)]] }),
  paymentFailed: (s, d) => make(s, 'Action needed: your Saint Pets payment did not go through', 'We couldn\u2019t process your payment',
    ['Your latest membership payment did not go through, so your membership is currently marked past due.', 'Please contact our team so we can help you get it sorted out.'], { details: [['Member ID', d.memberId]] }),
  expiryReminder: (s, d) => make(s, 'Your Saint Pets membership ends soon', 'Your membership ends soon',
    [`Your ${d.planName} membership ends on ${date(d.endDate)}.`, 'You can renew in a couple of minutes using the secure link below.'],
    { details: [['Member ID', d.memberId], ['Ends', date(d.endDate)]], button: { label: 'Renew my membership', url: d.renewalUrl } }),
  renewalLink: (s, d) => make(s, 'Your Saint Pets renewal link', 'Renew your membership', ['Use the secure link below to renew your membership. It works for a limited time.'], { details: [['Member ID', d.memberId]], button: { label: 'Renew my membership', url: d.renewalUrl } }),
  assistanceReceived: (s, d) => make(s, `We received your request ${d.requestNumber}`, 'We received your request',
    ['Thank you. We\u2019ve received your request and a member of our team will contact the veterinary clinic and follow up with you.', 'Submitting a request does not mean the bill has been approved or paid. We\u2019ll let you know about each step.'],
    { details: [['Request number', d.requestNumber], ['Pet', d.petName], ['Clinic', d.clinicName], ['Bill amount', money(d.billAmountCents)]] }),
  assistanceAlert: (s, d) => make(s, `New assistance request ${d.requestNumber}`, 'New assistance request',
    ['A member has submitted a veterinary assistance request.'],
    { details: [['Request', d.requestNumber], ['Owner', d.ownerName], ['Member ID', d.memberId], ['Pet', d.petName], ['Clinic', d.clinicName], ['Clinic phone', d.clinicPhone], ['Bill amount', money(d.billAmountCents)], ['Files', String(d.fileCount)]], button: { label: 'Open in dashboard', url: d.adminUrl } }),
  assistanceStatus: (s, d) => {
    const lines = { under_review: 'Our team is reviewing your request.', contacting_clinic: 'Our team is contacting the veterinary clinic about your request.', approved: 'Your request has been approved. Our team is working with the clinic.', completed: 'Your request has been completed.', rejected: 'We\u2019re sorry, but we were not able to approve this request.', new: 'Your request is back in our queue.' };
    return make(s, `Update on your request ${d.requestNumber}`, 'An update on your request', [lines[d.status] || 'The status of your request changed.', ...(d.memberMessage ? [d.memberMessage] : [])],
      { details: [['Request number', d.requestNumber], ['Status', d.status.replace('_', ' ')], ['Pet', d.petName]] });
  },
};
