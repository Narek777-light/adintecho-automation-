const MAILJET_SEND_URL = 'https://api.mailjet.com/v3.1/send';

function clean(value, max = 2000) {
  return String(value ?? '').trim().slice(0, max);
}

function escapeHtml(value) {
  return clean(value).replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[char]));
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function sendMailjet(message) {
  const apiKey = process.env.MAILJET_API_KEY;
  const secretKey = process.env.MAILJET_SECRET_KEY;
  if (!apiKey || !secretKey) throw new Error('Mailjet credentials are not configured');

  const response = await fetch(MAILJET_SEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:${secretKey}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ Messages: [message] })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Mailjet send failed', response.status, data);
    throw new Error('Mailjet could not send the message');
  }
  return data;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const name = clean(body.name, 120);
    const email = clean(body.email, 254);
    const phone = clean(body.phone, 80);
    const plan = clean(body.plan, 160);
    const message = clean(body.message, 4000);
    const website = clean(body.website, 200);

    if (website) return res.status(200).json({ ok: true });
    if (!name || !email || !isEmail(email)) return res.status(400).json({ error: 'Please provide a valid name and email.' });

    const fromEmail = process.env.MAILJET_FROM_EMAIL;
    const fromName = process.env.MAILJET_FROM_NAME || 'Adintecho';
    const notifyEmail = process.env.MAILJET_NOTIFY_EMAIL || fromEmail;
    if (!fromEmail || !notifyEmail) throw new Error('Mailjet sender/recipient is not configured');

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safePhone = escapeHtml(phone || 'Not provided');
    const safePlan = escapeHtml(plan || 'Not selected');
    const safeMessage = escapeHtml(message || 'No message provided').replace(/\n/g, '<br>');

    await sendMailjet({
      From: { Email: fromEmail, Name: fromName },
      To: [{ Email: notifyEmail, Name: 'Adintecho' }],
      ReplyTo: { Email: email, Name: name },
      Subject: `New Adintecho project request from ${name}`,
      TextPart: `New Adintecho project request\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || 'Not provided'}\nPlan: ${plan || 'Not selected'}\n\nMessage:\n${message || 'No message provided'}`,
      HTMLPart: `<h2>New Adintecho project request</h2><p><strong>Name:</strong> ${safeName}</p><p><strong>Email:</strong> ${safeEmail}</p><p><strong>Phone:</strong> ${safePhone}</p><p><strong>Plan:</strong> ${safePlan}</p><p><strong>Message:</strong><br>${safeMessage}</p>`
    });

    await sendMailjet({
      From: { Email: fromEmail, Name: fromName },
      To: [{ Email: email, Name: name }],
      Subject: 'We received your Adintecho request',
      TextPart: `Hi ${name},\n\nThanks for contacting Adintecho. We received your project request and will follow up using the contact details you provided.\n\nAdintecho\n(626) 877-4747`,
      HTMLPart: `<p>Hi ${safeName},</p><p>Thanks for contacting Adintecho. We received your project request and will follow up using the contact details you provided.</p><p>Adintecho<br>(626) 877-4747</p>`
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Contact form error', error);
    return res.status(500).json({ error: 'Unable to send your request right now.' });
  }
}
