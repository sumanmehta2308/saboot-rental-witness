import nodemailer from 'nodemailer';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return null;
  }

  const port = Number(SMTP_PORT || 465);
  // Port 587 uses STARTTLS (secure: false); Port 465 uses implicit TLS (secure: true)
  const secure = port === 465 ? true : port === 587 ? false : SMTP_SECURE !== 'false';

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
  });

  return transporter;
}

async function sendViaResendApi({ apiKey, from, to, subject, html, attachments = [] }) {
  const payload = {
    from,
    to: Array.isArray(to) ? to : [to],
    subject,
    html,
    ...(attachments.length > 0
      ? {
          attachments: attachments.map((att) => ({
            filename: att.filename,
            content: Buffer.isBuffer(att.content)
              ? att.content.toString('base64')
              : att.content,
          })),
        }
      : {}),
  };

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend API error (${res.status}): ${errText}`);
  }
  return res.json();
}

/**
 * Send transactional email via Resend HTTPS API (port 443, Render-safe) or SMTP with strict 6s timeout.
 */
export async function sendMail({ to, subject, html, attachments = [] }) {
  const from = process.env.MAIL_FROM || 'Saboot Witness <onboarding@resend.dev>';
  const resendKey =
    process.env.RESEND_API_KEY ||
    (process.env.SMTP_PASS?.startsWith('re_') ? process.env.SMTP_PASS : null);

  if (resendKey) {
    return sendViaResendApi({ apiKey: resendKey, from, to, subject, html, attachments });
  }

  const tx = getTransporter();
  if (!tx) {
    console.warn(`[Mailer:DEV-FALLBACK] Email not configured. to=${to} subject="${subject}"`);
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
