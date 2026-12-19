// Email bhejne ka helper (nodemailer). SMTP env vars na hon to email nahi jaata —
// development me reset link console pe print hota hai, production me sirf warning (token kabhi log nahi hota).
const nodemailer = require("nodemailer");

const isProd = process.env.NODE_ENV === "production";
const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

let transporter = null;
if (smtpConfigured) {
  const port = Number(process.env.SMTP_PORT) || 587;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465, // 465 = SSL, 587 = STARTTLS
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

// HTML me user ka naam daalne se pehle escape (email me bhi XSS jaisa kuch na ho)
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Password reset email — simple HTML + plain text fallback
async function sendResetEmail({ to, username, resetUrl }) {
  if (!transporter) {
    if (!isProd) {
      console.log(`[mail] SMTP not configured — password reset link for ${username}: ${resetUrl}`);
    } else {
      console.warn("[mail] SMTP not configured — password reset email could not be sent. Set SMTP_* env vars.");
    }
    return false;
  }
  const text =
    `Hi ${username},\n\nWe received a request to reset your WanderLust password.\n` +
    `Open this link to choose a new password (valid for 30 minutes):\n\n${resetUrl}\n\n` +
    `If you didn't request this, you can safely ignore this email.\n\n— WanderLust`;
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#faf8f5;padding:32px 16px">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e6dfd5;border-radius:16px;padding:32px">
      <h1 style="margin:0 0 8px;font-size:22px;color:#e3434b">WanderLust</h1>
      <p style="color:#1f1c19;font-size:15px">Hi ${esc(username)},</p>
      <p style="color:#1f1c19;font-size:15px">We received a request to reset your password. Click the button below to choose a new one. This link is valid for <strong>30 minutes</strong> and can be used once.</p>
      <p style="text-align:center;margin:28px 0">
        <a href="${esc(resetUrl)}" style="background:#e3434b;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold;display:inline-block">Reset password</a>
      </p>
      <p style="color:#6b645d;font-size:13px">Or paste this link into your browser:<br><span style="word-break:break-all">${esc(resetUrl)}</span></p>
      <p style="color:#6b645d;font-size:13px">If you didn't request this, you can safely ignore this email — your password won't change.</p>
    </div>
  </div>`;
  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject: "Reset your WanderLust password",
      text,
      html,
    });
    return true;
  } catch (err) {
    console.error("[mail] failed to send reset email:", err.message);
    return false;
  }
}

module.exports = { sendResetEmail, smtpConfigured };
