import nodemailer from "nodemailer";

const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_USER,
  SMTP_PASS,
  EMAIL_FROM = "noreply@vites.tr",
} = process.env as Record<string, string>;

let transporter: nodemailer.Transporter | null = null;

if (SMTP_HOST && SMTP_USER && SMTP_PASS && SMTP_PORT) {
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

export async function sendEmail(to: string, subject: string, html: string) {
  if (!transporter) {
    console.log("📧 [DEV EMAIL]", { to, subject, html });
    return;
  }
  await transporter.sendMail({ from: EMAIL_FROM, to, subject, html });
}

export function otpEmailTemplate(code: string) {
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:24px auto">
      <h2 style="margin:0 0 8px">Vites — Email Verification</h2>
      <p style="margin:0 0 12px">Your verification code is:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</div>
      <p style="color:#666;margin-top:12px">This code expires in 5 minutes.</p>
    </div>
  `;
}
