/**
 * Email (password-reset codes). Sends through SMTP when SMTP_HOST is set (Gmail app password, Brevo, SendGrid SMTP, …).
 * Without SMTP outside production, the message is printed to the API log instead, so the flow can be tried locally.
 */
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { MailDay } from '../models/MailDay.js';

/** The day's email allowance is used up (our own count, or the provider refused) */
export class MailLimitError extends Error {}

const today = () => new Date().toISOString().slice(0, 10);

/** Has today's allowance run out? (checked before looking anything up, so it reveals nothing) */
export async function mailDayFull() {
  const day = await MailDay.findById(today()).lean();
  return !!day && (day.full || day.count >= env.mailDailyLimit);
}

/**
 * Tell the admin (ALERT_EMAIL) about an email problem, once per kind per day. Sent outside the daily
 * count (it uses the room left below the provider's own limit). Never throws: it only logs.
 */
export async function alertAdmin(kind, detail) {
  if (!env.alertEmail) return;
  try {
    // claim this kind for today; a second claim collides with today's doc (11000) or matches nothing
    const r = await MailDay.updateOne({ _id: today(), alerts: { $ne: kind } }, { $addToSet: { alerts: kind } }, { upsert: true });
    if (!r.modifiedCount && !r.upsertedCount) return;
  } catch (e) {
    if (e?.code === 11000) return;
    logger.error({ err: e.message }, 'could not record the email alert');
    return;
  }
  const subject = `CodeBattle email problem: ${ALERT_TITLES[kind] ?? kind}`;
  const text = `${detail}\n\nDay (UTC): ${today()}\nDaily limit: ${env.mailDailyLimit}\n\nYou get at most one email like this per day for each kind of problem.`;
  try {
    if (!mailConfigured()) {
      sent.push({ to: env.alertEmail, subject, text, alert: kind });
      if (process.env.NODE_ENV !== 'test') logger.warn({ to: env.alertEmail, subject, text }, 'email alert (SMTP not set, shown here)');
      return;
    }
    await getTransport().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to: env.alertEmail, subject, text });
  } catch (e) {
    logger.error({ err: e.message, kind }, 'could not email the alert either');
  }
}

const ALERT_TITLES = {
  daily_limit: 'daily limit reached',
  provider_limit: 'the mail provider refused (daily limit)',
  send_failed: 'sending failed',
};

/** Today's count is used up: alert once, then the caller tells the user */
export function mailLimitReached() {
  void alertAdmin(
    'daily_limit',
    `CodeBattle has sent ${env.mailDailyLimit} emails today, its daily limit (MAIL_DAILY_LIMIT). Until tomorrow (UTC), Forgot password tells students to log in with Continue with Google instead.\n\nIf this happens often, switch SMTP_* in backend/.env to a bulk email service (Brevo, Amazon SES, ...) and raise MAIL_DAILY_LIMIT.`,
  );
}

/** Count one email against today's allowance, atomically. Throws MailLimitError if there's none left. */
async function reserveMail() {
  try {
    await MailDay.findOneAndUpdate(
      { _id: today(), full: { $ne: true }, count: { $lt: env.mailDailyLimit } },
      { $inc: { count: 1 } },
      { upsert: true },
    );
  } catch (e) {
    // no matching doc → the upsert collides with today's full doc
    if (e?.code === 11000) {
      mailLimitReached();
      throw new MailLimitError('Daily email limit reached');
    }
    throw e;
  }
}

// Gmail: "550 5.4.5 Daily user sending limit exceeded"; other providers say quota / rate limit
// (a wrong password or a passing hiccup is not the daily limit, so those don't stop sending for the day)
const isProviderLimit = (e) => /5\.4\.5|sending limit|daily\b.*\blimit|quota exceeded/i.test(`${e?.response ?? ''} ${e?.message ?? ''}`);

let transport;
let sent = []; // tests: messages "sent" with no SMTP configured
export const _sentMail = () => sent;
export const _clearMail = () => {
  sent = [];
};

// tests never send real email, even when .env has SMTP settings
export const mailConfigured = () => !!process.env.SMTP_HOST && process.env.NODE_ENV !== 'test';

function getTransport() {
  if (transport) return transport;
  const port = Number(process.env.SMTP_PORT || 587);
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transport;
}

/** Send one email. Throws if SMTP is configured and sending fails. */
export async function sendMail({ to, subject, text, html }) {
  await reserveMail();
  if (!mailConfigured()) {
    if (env.isProd) throw new Error('Email is not configured on the server (SMTP_HOST)');
    sent.push({ to, subject, text });
    if (process.env.NODE_ENV !== 'test') logger.warn({ to, subject, text }, 'SMTP_HOST is not set, so this email was not sent. It is shown here instead (dev only).');
    return;
  }
  try {
    await getTransport().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text, html });
  } catch (e) {
    if (isProviderLimit(e)) {
      await MailDay.updateOne({ _id: today() }, { $set: { full: true } }, { upsert: true });
      logger.error({ err: e.message }, 'the mail provider refused: daily limit reached, no more emails today');
      void alertAdmin('provider_limit', `The mail provider refused to send more email today: ${e.message}\n\nCodeBattle has stopped sending until tomorrow (UTC). Forgot password tells students to use Continue with Google.`);
      throw new MailLimitError(e.message);
    }
    void alertAdmin('send_failed', `An email could not be sent: ${e.message}\n\nCheck SMTP_HOST, SMTP_USER and SMTP_PASS in backend/.env (for Gmail, an app password), and that the server has internet.`);
    throw e;
  }
}
