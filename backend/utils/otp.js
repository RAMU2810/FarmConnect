import crypto from 'node:crypto';
import bcrypt from 'bcrypt';

export function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

export async function hashOtp(otp) {
  return bcrypt.hash(String(otp), 10);
}
