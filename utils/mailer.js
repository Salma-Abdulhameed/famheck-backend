import nodemailer from "nodemailer";

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user, pass },
  });
  return transporter;
}

export async function sendSahulatEmail({ to, subject, text }) {
  try {
    const client = getTransporter();
    if (!client || !to) return { skipped: true };

    const from = process.env.MAIL_FROM?.trim() || process.env.SMTP_USER?.trim();
    const info = await client.sendMail({ from, to, subject, text });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn("Email notification skipped:", err.message);
    return { skipped: true, error: err.message };
  }
}
