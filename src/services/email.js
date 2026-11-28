const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

function escapeHtml(value) {
  if (typeof value !== 'string') return String(value);
  const map = {
    '&': '&' + 'amp;',
    '<': '&' + 'lt;',
    '>': '&' + 'gt;',
    '"': '&' + 'quot;',
    "'": '&' + '#x27;',
  };
  return value.replace(/[&<>"']/g, (ch) => map[ch]);
}

async function sendCodeEmail(to, code) {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.BREVO_SENDER_EMAIL;
  const fromName = process.env.BREVO_SENDER_NAME || 'Crypto Site';
  if (!apiKey || !fromEmail) throw new Error('Email service is not configured');

  const htmlContent = `<p>Your Crypto Site verification code is <b>${escapeHtml(String(code))}</b>. It expires in 10 minutes. If you didn't try to sign in, ignore this email.</p>`;

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: fromName, email: fromEmail },
      to: [{ email: to }],
      subject: 'Your Crypto Site verification code',
      htmlContent,
    }),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body.message || body.error || '';
    } catch (_) {
      detail = '';
    }
    throw new Error(`Brevo email request failed (${response.status})${detail ? `: ${detail}` : ''}`);
  }

  return true;
}

module.exports = { sendCodeEmail };