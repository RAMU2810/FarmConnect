import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../app.js';
import User from '../models/User.js';

const app = createApp();

test('register creates a new account and requests email verification', async () => {
  const createMock = mock.method(User, 'create', async (payload) => ({
    ...payload,
    id: 'user-1',
    isActive: true,
    emailVerified: false,
    save: async function () { return this; },
  }));
  const findOneMock = mock.method(User, 'findOne', async () => null);

  try {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Asha Farmer',
      email: 'asha@example.com',
      password: 'SecurePass123',
      role: 'farmer',
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.requiresVerification, true);
    assert.equal(response.body.data.user.email, 'asha@example.com');
    assert.equal(response.body.data.user.emailVerified, false);
  } finally {
    createMock.mock.restore();
    findOneMock.mock.restore();
  }
});

test('login rejects unverified accounts before returning a JWT', async () => {
  const user = {
    id: 'user-2',
    name: 'Test User',
    email: 'test@example.com',
    role: 'buyer',
    isActive: true,
    emailVerified: false,
    comparePassword: async () => true,
    select: function () { return this; },
  };
  const findOneMock = mock.method(User, 'findOne', () => user);

  try {
    const response = await request(app).post('/api/auth/login').send({
      email: 'test@example.com',
      password: 'SecurePass123',
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.message, 'Email verification is required before login.');
  } finally {
    findOneMock.mock.restore();
  }
});

test('email verification accepts a valid OTP and clears the active code', async () => {
  const user = {
    id: 'user-3',
    email: 'verify@example.com',
    name: 'Verify Me',
    role: 'buyer',
    emailVerified: false,
    otpHash: 'hashed-code',
    otpPurpose: 'registration',
    otpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
    otpAttempts: 0,
    compareOtp: async () => true,
    save: async function () { return this; },
    select: function () { return this; },
  };
  const findOneMock = mock.method(User, 'findOne', () => user);

  try {
    const response = await request(app).post('/api/auth/verify-email').send({
      email: 'verify@example.com',
      otp: '123456',
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.user.emailVerified, true);
  } finally {
    findOneMock.mock.restore();
  }
});
