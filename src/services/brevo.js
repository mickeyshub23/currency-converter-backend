const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

function escapeHtml(value) {
  if (typeof value !== 'string') return String(value);
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

async function sendEmail({ to, subject, textContent, htmlContent, replyTo, replyToName }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME || 'Crypto Site';
  if (!apiKey || !senderEmail) throw new Error('Brevo is not configured');

  const payload = {
    sender: { name: escapeHtml(senderName), email: senderEmail },
    to: [{ email: to, name: to }],
    subject,
    textContent,
    htmlContent,
  };
  if (replyTo) {
    payload.replyTo = { email: replyTo, name: escapeHtml(replyToName || replyTo) };
  }

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let body;
  try {
    body = await response.json();
  } catch (_) {
    body = {};
  }

  if (!response.ok) {
    const message = body.message || body.error || 'Brevo request failed';
    throw new Error(`Brevo (${response.status}): ${message}`);
  }
  return body;
}

async function sendOtpEmail({ to, name, code }) {
  const text = `Hi ${name || 'there'},\n\nYour verification code is: ${code}\n\nIt expires in 5 minutes. If you did not request this code, you can safely ignore this email.`;
  const html = `
    <p>Hi ${escapeHtml(name || 'there')},</p>
    <p>Your verification code is:</p>
    <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${code}</p>
    <p>It expires in 5 minutes. If you did not request this code, you can safely ignore this email.</p>
  `;
  return sendEmail({ to, subject: 'Your verification code', textContent: text, htmlContent });
}

async function sendContactEmail({ name, email, subject, message }) {
  const text = `New contact form submission\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}\n\nMessage:\n${message}`;
  const html = `
    <h2>New contact form submission</h2>
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
    <p><strong>Message:</strong></p>
    <p style="white-space: pre-wrap;">${escapeHtml(message)}</p>
  `;
  return sendEmail({
    to: process.env.CONTACT_EMAIL,
    subject: `[Contact] ${subject}`,
    textContent: text,
    htmlContent,
    replyTo: email,
    replyToName: name,
  });
}

async function sendVerificationEmail({ to, name, code }) {
  const text = `Hi ${name || 'there'},\n\nYour email verification code is: ${code}\n\nIt expires in 10 minutes. If you did not request this code, you can safely ignore this email.`;
  const html = `
    <p>Hi ${escapeHtml(name || 'there')},</p>
    <p>Your email verification code is:</p>
    <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${code}</p>
    <p>It expires in 10 minutes. If you did not request this code, you can safely ignore this email.</p>
  `;
  return sendEmail({ to, subject: 'Verify your email address', textContent: text, htmlContent });
}

module.exports = { sendEmail, sendOtpEmail, sendContactEmail, sendVerificationEmail };