import nodemailer from 'nodemailer';
import { config } from '../config/env.js';
import { AppError } from './errors.js';

export const sendOtpEmail = async (email, otp) => {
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
  await transport.sendMail({
    from: config.smtpFrom,
    to: email,
    subject: 'FarmConnect email verification code',
    text: `Your FarmConnect verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`
  });
};
