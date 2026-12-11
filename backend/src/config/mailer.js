import nodemailer from 'nodemailer';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 465),
    secure: SMTP_SECURE !== 'false',
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });

  return transporter;
}

export async function sendMail({ to, subject, html, attachments = [] }) {
  const tx = getTransporter();
  const from = process.env.MAIL_FROM || 'Saboot Witness <noreply@saboot.app>';

  if (!tx) {
    console.warn(`[Mailer:DEV-FALLBACK] SMTP not configured. Email to=${to} subject="${subject}"`);
    return { mocked: true, to, subject };
  }

  return tx.sendMail({
    from,
    to,
    subject,
    html,
    attachments,
  });
}
