import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-profile-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { users, workers }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);
const { config } = await import('../config/env.js');

const accounts = ['buyer', 'farmer', 'equipment_owner', 'worker'].map((role) => {
  const id = randomUUID();
  return {
    id,
    role,
    token: jwt.sign({ sub: id, role }, config.jwtSecret),
    email: `${role}@example.test`
  };
});

const workerAccount = accounts.find((account) => account.role === 'worker');
const workerFixture = {
  id: workerAccount.id,
  userId: workerAccount.id,
  fullName: 'Worker Name',
  mobileNumber: '9876543210',
  location: 'Old Worker Address',
  skills: ['Harvesting'],
  wageType: 'daily',
  wageAmount: 800,
  experienceYears: 2,
  availableDates: [],
  isAvailable: true,
  createdAt: new Date().toISOString()
};

let server;
let baseUrl;

const callApi = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { status: response.status, data: await response.json() };
};

before(async () => {
  for (const account of accounts) {
    users.push({
      id: account.id,
      name: `${account.role} account`,
      email: account.email,
      mobileNumber: '9876543210',
      role: account.role,
      isVerified: true,
      isBlocked: false,
      createdAt: new Date().toISOString()
    });
  }
  workers.push(workerFixture);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())
  );
});

test('role-specific profile fields persist, including worker details', async () => {
  const buyer = accounts.find((account) => account.role === 'buyer');
  const farmer = accounts.find((account) => account.role === 'farmer');
  const equipmentOwner = accounts.find((account) => account.role === 'equipment_owner');

  const buyerUpdate = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: buyer.token,
    body: {
      name: 'Updated Buyer',
      mobileNumber: '+91 9876543210',
      email: 'buyer.updated@example.test',
      address: 'Customer Address'
    }
  });
  assert.equal(buyerUpdate.status, 200);
  assert.equal(buyerUpdate.data.data.user.address, 'Customer Address');
  assert.equal((await callApi('/api/auth/profile', { token: buyer.token }))
    .data.data.user.email, 'buyer.updated@example.test');

  const farmerUpdate = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: farmer.token,
    body: {
      name: 'Updated Farmer',
      mobileNumber: '9876543211',
      email: 'farmer.updated@example.test',
      location: 'Farm Location',
      farmSize: '5 acres'
    }
  });
  assert.equal(farmerUpdate.status, 200);
  const farmerProfile = (await callApi('/api/auth/profile', { token: farmer.token })).data.data.user;
  assert.equal(farmerProfile.location, 'Farm Location');
  assert.equal(farmerProfile.farmSize, '5 acres');

  const ownerUpdate = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: equipmentOwner.token,
    body: {
      name: 'Updated Owner',
      mobileNumber: '9876543212',
      email: 'owner.updated@example.test',
      address: 'Owner Address'
    }
  });
  assert.equal(ownerUpdate.status, 200);
  assert.equal(ownerUpdate.data.data.user.address, 'Owner Address');

  const workerUpdate = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: workerAccount.token,
    body: {
      name: 'Updated Worker',
      mobileNumber: '9876543213',
      email: 'worker.updated@example.test',
      address: 'Worker Address'
    }
  });
  assert.equal(workerUpdate.status, 200);
  const workerProfile = (await callApi('/api/workers/my-profile', {
    token: workerAccount.token
  })).data.data.worker;
  assert.equal(workerProfile.fullName, 'Updated Worker');
  assert.equal(workerProfile.mobileNumber, '9876543213');
  assert.equal(workerProfile.location, 'Worker Address');
  assert.deepEqual(workerProfile.skills, ['Harvesting']);
});

test('profile updates reject duplicate email addresses', async () => {
  const farmer = accounts.find((account) => account.role === 'farmer');
  const result = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: farmer.token,
    body: { email: 'worker.updated@example.test' }
  });
  assert.equal(result.status, 409);
});
