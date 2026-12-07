import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../app.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_ORIGIN = 'http://localhost:5173/';
const app = createApp();

test('health endpoint returns a successful JSON response', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { success: true, data: { status: 'ok' } });
});

test('CORS allows the Vite origin when configured with a trailing slash', async () => {
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5173');
  assert.equal(response.status, 200);
  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5173');
});

test('unknown routes return a consistent 404 response', async () => {
  const response = await request(app).get('/api/not-a-route');
  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.match(response.body.message, /Route not found/);
});

test('registration rejects malformed input before database access', async () => {
  const response = await request(app).post('/api/auth/register').send({
    name: '',
    email: 'not-an-email',
    password: 'short',
  });
  assert.equal(response.status, 400);
  assert.equal(response.body.message, 'Request validation failed');
  assert.ok(response.body.errors.length >= 3);
});

test('protected routes reject requests without a bearer token', async () => {
  const response = await request(app).get('/api/users/me');
  assert.equal(response.status, 401);
  assert.equal(response.body.message, 'Authentication required');
});

test('CORS rejects origins outside the configured allowlist', async () => {
  const response = await request(app)
    .get('/api/health')
    .set('Origin', 'https://not-allowed.example');
  assert.equal(response.status, 403);
  assert.equal(response.body.message, 'Origin is not allowed by CORS');
});
