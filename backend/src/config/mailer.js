const SENDGRID_ENDPOINT = 'https://api.sendgrid.com/v3/mail/send';

/**
 * Parse `"Display Name <email@example.com>"` into `{ name, email }` for SendGrid.
 */
export function parseMailFrom(fromStr) {
  const raw = String(fromStr || 'Saboot Witness <noreply@saboot.app>').trim();
  const match = raw.match(/^(.*)<([^>]+)>$/);
  if (match) {
    const name = match[1].trim().replace(/^["']|["']$/g, '');
    const email = match[2].trim();
    return name ? { name, email } : { email };
  }
  return { name: 'Saboot Witness', email: raw };
}

/**
 * Send email via SendGrid v3 REST API over HTTPS (port 443 — compatible with Render Free Tier).
 * Returns { accepted, status, messageId } since SendGrid responds with 202 Accepted and an empty body.
 */
export async function sendViaSendGridApi({ to, subject, html, attachments = [], apiKey, fromStr, fetcher = fetch }) {
  const recipients = (Array.isArray(to) ? to : [to])
    .filter(Boolean)
    .map((email) => ({ email: String(email).trim() }));

  if (recipients.length === 0) {
    throw new Error('SENDGRID_NO_RECIPIENTS');
  }

  const from = parseMailFrom(fromStr);
  const body = {
    personalizations: [{ to: recipients }],
    from,
    subject,
    content: [{ type: 'text/html', value: html }],
  };

  if (attachments.length > 0) {
    body.attachments = attachments.map((att) => ({
      content: Buffer.isBuffer(att.content)
        ? att.content.toString('base64')
        : Buffer.from(att.content || '').toString('base64'),
      filename: att.filename,
      type: att.contentType || 'application/octet-stream',
      disposition: 'attachment',
    }));
  }

  const res = await fetcher(SENDGRID_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`SendGrid API error (${res.status}): ${errText}`);
  }

  return {
    accepted: true,
    status: res.status,
    messageId: res.headers?.get?.('x-message-id') || null,
  };
}

/**
 * Dispatch transactional email via SendGrid HTTPS v3 API.
 * Falls back cleanly to a dev-only console log when SENDGRID_API_KEY is not configured.
 */
export async function sendMail({ to, subject, html, attachments = [] }) {
  const apiKey = process.env.SENDGRID_API_KEY?.trim();
  const fromStr = process.env.MAIL_FROM || 'Saboot Witness <noreply@saboot.app>';

  if (!apiKey) {
    console.warn(`[Mailer:DEV-FALLBACK] SENDGRID_API_KEY not set — email logged locally -> To: ${to} | Subject: ${subject}`);
    return { mocked: true, to, subject };
  }

  return sendViaSendGridApi({ to, subject, html, attachments, apiKey, fromStr });
}
