import process from 'node:process';

export function getAllowedClientOrigins() {
  return (process.env.CLIENT_ORIGIN ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''));
}
