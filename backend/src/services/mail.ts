import nodemailer from 'nodemailer';
import { config } from '../config';

export async function sendOtpEmail(to: string, otp: string) {
  const text = `Your Resumatch password reset code is ${otp}. It expires in 10 minutes. If you did not ask to reset your password, you can ignore this email.`;
  const html = `<p>Your Resumatch password reset code is <strong style="font-size:20px;letter-spacing:4px">${otp}</strong>.</p>
<p>It expires in 10 minutes. If you did not ask to reset your password, you can ignore this email.</p>`;

  if (!config.smtpHost || !config.smtpUser) {
    if (config.isProd) throw new Error('Email is not configured');
    console.log(`[dev] Password reset OTP for ${to}: ${otp}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    auth: { user: config.smtpUser, pass: config.smtpPass },
  });

  await transporter.sendMail({
    from: config.smtpFrom,
    to,
    subject: 'Your Resumatch reset code',
    text,
    html,
  });
}
