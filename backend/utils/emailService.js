import nodemailer from 'nodemailer';
import { config } from '../config/env.js';
import { AppError } from './errors.js';

export const sendOtpEmail = async (email, otp, purpose) => {
  const isTestTransport = process.env.NODE_ENV === 'test';
  if (!config.smtpHost || !config.smtpFrom ||
      (!isTestTransport && (!config.smtpUser || !config.smtpPassword))) {
    throw new AppError(503, 'Email delivery is not configured. Set Gmail SMTP settings in the backend environment.');
  }

  const transport = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    ...(config.smtpUser && config.smtpPassword
      ? { auth: { user: config.smtpUser, pass: config.smtpPassword } }
      : {})
  });
  const senderAddress = config.smtpFrom.match(/<\s*([^<>]+)\s*>/)?.[1].trim()
    || config.smtpFrom.trim();
  const isPasswordReset = purpose === 'password_reset';

  await transport.sendMail({
    from: { name: 'Farm Connect', address: senderAddress },
    to: email,
    subject: isPasswordReset
      ? 'Farm Connect password reset code'
      : 'Farm Connect email verification code',
    text: isPasswordReset
      ? `Your Farm Connect password reset code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`
      : `Your Farm Connect email verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`
  });
};
