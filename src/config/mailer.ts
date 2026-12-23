import nodemailer from 'nodemailer';
import envVariables from './env';

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = envVariables;

export const isMailerConfigured = Boolean(
  SMTP_HOST && SMTP_USER && SMTP_PASS && MAIL_FROM
);

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  // Port 465 uses TLS from the start. Other ports must upgrade to it.
  secure: SMTP_PORT === 465,
  requireTLS: SMTP_PORT !== 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
  // In milliseconds. The defaults let a request wait for minutes.
  connectionTimeout: 5_000,
  greetingTimeout: 5_000,
  socketTimeout: 10_000,
});

interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export const sendEmail = async (email: Email) => {
  await transporter.sendMail({ from: MAIL_FROM, ...email });
};

export const sendPasswordResetEmail = async (
  to: string,
  resetUrl: string,
  expiresAt: Date
) => {
  const expiry = `${expiresAt.toISOString().slice(11, 16)} UTC`;

  await sendEmail({
    to,
    subject: 'Reset your MentorLoop password',
    text: `Open this link to set a new password:\n\n${resetUrl}\n\nThe link works once and expires at ${expiry}. If you did not ask for it, ignore this email.`,
    html: `<p>Open this link to set a new password:</p>
<p><a href="${resetUrl}">Set a new password</a></p>
<p>The link works once and expires at ${expiry}. If you did not ask for it, ignore this email.</p>`,
  });
};
