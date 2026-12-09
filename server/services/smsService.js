/**
 * Real SMS delivery helper using Twilio REST API when configured via environment variables.
 * Never claims delivery without provider confirmation.
 */
export async function sendSmsBroadcast({ message, recipients = [] }) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();

  if (!accountSid || !authToken || !fromNumber) {
    return {
      configured: false,
      status: 'not_configured',
      attempted: 0,
      delivered: 0,
      failed: 0,
      detail: 'SMS provider credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) are not configured.',
    };
  }

  const validRecipients = recipients.filter((num) => typeof num === 'string' && num.trim().length >= 8);
  if (validRecipients.length === 0) {
    return {
      configured: true,
      status: 'no_recipients',
      attempted: 0,
      delivered: 0,
      failed: 0,
      detail: 'No valid recipient phone numbers supplied.',
    };
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

  let delivered = 0;
  let failed = 0;
  const results = [];

  for (const to of validRecipients) {
    try {
      const body = new URLSearchParams({
        To: to.trim(),
        From: fromNumber,
        Body: message,
      });
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.sid) {
        delivered += 1;
        results.push({ to, status: json.status || 'queued', sid: json.sid });
      } else {
        failed += 1;
        results.push({ to, status: 'failed', error: json.message || `HTTP ${resp.status}` });
      }
    } catch (err) {
      failed += 1;
      results.push({ to, status: 'failed', error: err.message });
    }
  }

  return {
    configured: true,
    status: failed === 0 ? 'sent' : delivered > 0 ? 'partial' : 'failed',
    attempted: validRecipients.length,
    delivered,
    failed,
    results,
  };
}
