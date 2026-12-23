const nodemailer = require('nodemailer');
const { env } = require('../config/env');

let transport = null;
const setTransport = (t) => { transport = t; }; // tests inject a capturing transport

function getTransport() {
  if (transport) return transport;
  if (env.emailProvider === 'smtp' && env.smtp.host) {
    transport = nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined });
  }
  return transport; // null => email disabled (development): messages are logged, not sent
}

async function sendMail({ to, subject, html, text, replyTo }) {
  const t = getTransport();
  if (!t) { if (process.env.NODE_ENV !== 'test') console.log(`[email disabled] to=${to} subject="${subject}"`); return { skipped: true }; }
  return t.sendMail({ from: env.emailFrom, to, subject, html, text, ...(replyTo && { replyTo }) });
}
module.exports = { sendMail, setTransport };
