import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { normalizePersonName } from '../../shared/nameUtils.js';

const deliveredEmails = [];

const smtpServer = net.createServer((socket) => {
  let buffer = '';
  let message = '';
  let readingMessage = false;
  socket.write('220 localhost FarmConnect test SMTP\r\n');

  socket.on('data', (chunk) => {
    buffer += chunk.toString();
    let lineEnd = buffer.indexOf('\r\n');
    while (lineEnd >= 0) {
      const line = buffer.slice(0, lineEnd);
      buffer = buffer.slice(lineEnd + 2);

      if (readingMessage) {
        if (line === '.') {
          deliveredEmails.push(message);
          message = '';
          readingMessage = false;
          socket.write('250 Message accepted\r\n');
        } else {
          message += `${line}\n`;
        }
      } else if (/^(EHLO|HELO)\s/i.test(line)) {
        socket.write('250-localhost\r\n250 SIZE 10485760\r\n');
      } else if (/^(MAIL FROM|RCPT TO|RSET|NOOP)\s?/i.test(line)) {
        socket.write('250 OK\r\n');
      } else if (line === 'DATA') {
        readingMessage = true;
        socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
      } else if (line === 'QUIT') {
        socket.write('221 Bye\r\n');
        socket.end();
      } else {
        socket.write('250 OK\r\n');
      }

      lineEnd = buffer.indexOf('\r\n');
    }
  });
});

await new Promise((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-api-tests';
process.env.NODE_ENV = 'test';
process.env.SMTP_HOST = '127.0.0.1';
process.env.SMTP_PORT = String(smtpServer.address().port);
process.env.SMTP_FROM = 'Legacy Sender <noreply@example.test>';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { users }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);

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
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, data };
};

const latestEmailOtp = () => {
  const match = deliveredEmails.at(-1)?.match(/code is (\d{6})/);
  assert.ok(match, 'Expected Nodemailer to deliver an email containing a six-digit OTP.');
  return match[1];
};

const registerAndVerify = async (name, email, role) => {
  const roles = Array.isArray(role) ? role : [role];
  const body = {
    name,
    email,
    mobileNumber: '+1 (415) 555-0199',
    password: 'FarmLinkPass123',
    location: 'Nashik',
    ...(roles.length === 1 ? { role: roles[0] } : { roles })
  };
  if (roles.includes('worker')) {
    body.workerProfile = {
      fullName: name,
      mobileNumber: '+1 (415) 555-0199',
      location: 'Nashik',
      skills: ['Harvesting'],
      wageType: 'daily',
      wageAmount: 100,
      experienceYears: 2,
      availableDates: [new Date().toISOString().slice(0, 10)]
    };
  }
  const registration = await callApi('/api/auth/register', {
    method: 'POST',
    body
  });
  assert.equal(registration.status, 202);
  assert.equal(registration.data.success, true);
  assert.match(deliveredEmails.at(-1), /^From:.*Farm Connect/m);
  assert.match(deliveredEmails.at(-1), /^Subject: Farm Connect email verification code$/m);
  assert.match(deliveredEmails.at(-1), /Your Farm Connect email verification code is \d{6}\./);
  assert.equal(JSON.stringify(registration.data).includes(latestEmailOtp()), false);
  assert.deepEqual(Object.keys(registration.data.data).sort(), ['email', 'verificationId']);

  const emailsBeforePendingLogin = deliveredEmails.length;
  const beforeVerificationLogin = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'FarmLinkPass123' }
  });
  assert.equal(beforeVerificationLogin.status, 403);
  assert.match(beforeVerificationLogin.data.message, /verify your email/i);
  assert.equal(deliveredEmails.length, emailsBeforePendingLogin);

  const verification = await callApi('/api/auth/register/verify', {
    method: 'POST',
    body: {
      verificationId: registration.data.data.verificationId,
      otp: latestEmailOtp()
    }
  });
  assert.equal(verification.status, 200);
  assert.equal(verification.data.data.user.role, roles[0]);
  assert.deepEqual(verification.data.data.user.roles, roles);
  assert.equal(Object.hasOwn(verification.data.data.user, 'passwordHash'), false);
  assert.equal(typeof verification.data.data.token, 'string');
  return verification.data.data.user;
};

const loginWithPassword = async (email, password = 'FarmLinkPass123', extra = {}) => {
  const emailCountBeforeLogin = deliveredEmails.length;
  const login = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email, password, ...extra }
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.success, true);
  assert.equal(typeof login.data.data.token, 'string');
  assert.equal(Object.hasOwn(login.data.data, 'verificationId'), false);
  assert.equal(deliveredEmails.length, emailCountBeforeLogin);
  return login.data.data;
};

const withClockAdvanced = async (milliseconds, callback) => {
  const originalNow = Date.now;
  Date.now = () => originalNow() + milliseconds;
  try {
    return await callback();
  } finally {
    Date.now = originalNow;
  }
};

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  users.push({
    id: randomUUID(),
    name: 'Test Admin',
    email: 'admin@example.test',
    passwordHash: await bcrypt.hash('AdminPassword123', 4),
    role: 'admin',
    isVerified: true,
    location: '',
    isBlocked: false,
    createdAt: new Date().toISOString()
  });
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await new Promise((resolve, reject) =>
    smtpServer.close((error) => error ? reject(error) : resolve())
  );
});

test('email OTP registration and password login for all roles', async () => {
  const farmer = await registerAndVerify('Test Farmer', 'farmer@example.test', 'farmer');
  const buyer = await registerAndVerify('Test Buyer', 'buyer@example.test', 'buyer');
  const worker = await registerAndVerify('Test Worker', 'worker@example.test', 'worker');
  const equipmentOwner = await registerAndVerify(
    'Equipment Owner',
    'owner@example.test',
    'equipment_owner'
  );
  assert.equal(farmer.mobileNumber, '+1 (415) 555-0199');
  assert.equal(worker.role, 'worker');
  assert.equal(equipmentOwner.role, 'equipment_owner');

  const farmerLogin = await loginWithPassword(
    farmer.email,
    'FarmLinkPass123',
    { role: 'buyer' }
  );
  const buyerLogin = await loginWithPassword(buyer.email);
  assert.equal(farmerLogin.user.role, 'farmer');
  assert.equal((await callApi('/api/auth/profile', { token: farmerLogin.token })).data.data.user.role, 'farmer');
  assert.equal((await callApi('/api/produce/mine', { token: farmerLogin.token })).status, 200);

  const invalidPassword = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email: farmer.email, password: 'WrongPassword123' }
  });
  assert.equal(invalidPassword.status, 401);
  assert.equal(invalidPassword.data.message, 'Email or password is incorrect.');

  const unverifiedUser = {
    id: randomUUID(),
    name: 'Unverified Test User',
    email: 'unverified@example.test',
    passwordHash: await bcrypt.hash('FarmLinkPass123', 4),
    role: 'farmer',
    isVerified: false,
    isBlocked: false,
    createdAt: new Date().toISOString()
  };
  users.push(unverifiedUser);
  const unverifiedLogin = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email: unverifiedUser.email, password: 'FarmLinkPass123' }
  });
  assert.equal(unverifiedLogin.status, 403);
  assert.match(unverifiedLogin.data.message, /verify your email/i);

  const invalidRoleUser = {
    id: randomUUID(),
    name: 'Invalid Role Test User',
    email: 'invalid-role@example.test',
    passwordHash: await bcrypt.hash('FarmLinkPass123', 4),
    role: 'unexpected',
    isVerified: true,
    isBlocked: false,
    createdAt: new Date().toISOString()
  };
  users.push(invalidRoleUser);
  const invalidRoleLogin = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email: invalidRoleUser.email, password: 'FarmLinkPass123' }
  });
  assert.equal(invalidRoleLogin.status, 403);
  assert.match(invalidRoleLogin.data.message, /invalid role/i);

  const updatedProfile = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: farmerLogin.token,
    body: {
      farmName: 'Green Acres',
      address: 'Farm Road',
      city: 'Nashik',
      state: 'Maharashtra',
      pincode: '422001'
    }
  });
  assert.equal(updatedProfile.status, 200);
  assert.equal(updatedProfile.data.data.user.farmName, 'Green Acres');
  assert.equal(updatedProfile.data.data.user.pincode, '422001');
  const unsupportedProfileField = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: farmerLogin.token,
    body: { role: 'admin' }
  });
  assert.equal(unsupportedProfileField.status, 400);
  const workerLogin = await loginWithPassword(worker.email);
  assert.equal(workerLogin.user.role, 'worker');
  const equipmentOwnerLogin = await loginWithPassword(equipmentOwner.email);
  assert.equal(equipmentOwnerLogin.user.role, 'equipment_owner');
  const adminLogin = await loginWithPassword('admin@example.test', 'AdminPassword123');
  assert.equal(adminLogin.user.role, 'admin');
  const adminToken = adminLogin.token;
  assert.ok(Array.isArray((await callApi('/api/admin/equipment', { token: adminToken })).data.equipment));
  assert.ok(Array.isArray((await callApi('/api/admin/bookings', { token: adminToken })).data.bookings));

  const listingResult = await callApi('/api/produce', {
    method: 'POST',
    token: farmerLogin.token,
    body: {
      produceName: 'Tomato',
      category: 'Vegetable',
      quantity: 50,
      unit: 'kg',
      expectedPrice: 20
    }
  });
  assert.equal(listingResult.status, 201);
  const produceId = listingResult.data.produce.id;
  assert.equal(listingResult.data.produce.location, '');
  const publicProduce = await callApi('/api/produce?search=tom');
  assert.equal(publicProduce.data.count, 1);
  assert.equal(publicProduce.data.produce[0].produceName, 'Tomato');
  assert.equal(publicProduce.data.produce[0].expectedPrice, 20);
  const farmerProduce = await callApi('/api/produce/mine', { token: farmerLogin.token });
  assert.equal(farmerProduce.data.produce[0].id, produceId);

  const invalidBid = await callApi('/api/bids', {
    method: 'POST',
    token: buyerLogin.token,
    body: { produceId, bidAmount: 25, quantity: 51 }
  });
  assert.equal(invalidBid.status, 400);

  const bidResult = await callApi('/api/bids', {
    method: 'POST',
    token: buyerLogin.token,
    body: { produceId, bidAmount: 25, quantity: 20, message: 'Ready to buy' }
  });
  assert.equal(bidResult.status, 201);
  const bidId = bidResult.data.bid.id;
  const bidNotification = await callApi('/api/notifications', { token: farmerLogin.token });
  assert.equal(bidNotification.data.data.unreadCount, 1);
  assert.equal(bidNotification.data.data.notifications[0].type, 'bid_received');
  const receivedBids = await callApi(`/api/bids/produce/${produceId}`, {
    token: farmerLogin.token
  });
  assert.equal(receivedBids.data.highestBid.id, bidId);

  const decision = await callApi(`/api/bids/${bidId}/decision`, {
    method: 'PATCH',
    token: farmerLogin.token,
    body: { status: 'accepted' }
  });
  assert.equal(decision.status, 200);
  assert.equal(decision.data.order.totalPrice, 500);
  const acceptedBidNotification = await callApi('/api/notifications', {
    token: buyerLogin.token
  });
  assert.equal(acceptedBidNotification.data.data.unreadCount, 1);
  assert.equal(acceptedBidNotification.data.data.notifications[0].type, 'bid_accepted');
  const orderId = decision.data.order.id;
  const confirmed = await callApi(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    token: farmerLogin.token,
    body: { status: 'Confirmed' }
  });
  assert.equal(confirmed.data.order.status, 'Confirmed');
  const cancelled = await callApi(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    token: buyerLogin.token,
    body: { status: 'Cancelled' }
  });
  assert.equal(cancelled.data.order.status, 'Cancelled');
  const orderNotifications = await callApi('/api/notifications', {
    token: buyerLogin.token
  });
  assert.equal(orderNotifications.data.data.unreadCount, 2);
  assert.equal(
    orderNotifications.data.data.notifications.some(
      (notification) => notification.type === 'order_status_updated'
    ),
    true
  );
  const farmerOrderNotifications = await callApi('/api/notifications', {
    token: farmerLogin.token
  });
  assert.equal(
    farmerOrderNotifications.data.data.notifications
      .some((notification) => notification.type === 'order_cancelled'),
    true
  );

  const analytics = await callApi('/api/analytics/prices?produceName=tom');
  assert.equal(analytics.data.prices[0].averagePrice, 25);
  const dashboard = await callApi('/api/admin/dashboard', { token: adminToken });
  assert.equal(dashboard.data.statistics.orders, 1);

  const blocked = await callApi(`/api/admin/users/${buyer.id}/block`, {
    method: 'PATCH',
    token: adminToken,
    body: { isBlocked: true }
  });
  assert.equal(blocked.status, 200);
  assert.equal((await callApi('/api/auth/profile', { token: buyerLogin.token })).status, 403);
});

test('registration and profile updates normalize names without changing other account data', async () => {
  const harsha = await registerAndVerify(
    '  harsha  ',
    'name-harsha@example.test',
    'buyer'
  );
  assert.equal(harsha.name, 'Harsha');

  const mandala = await registerAndVerify(
    '  mandala   vinay kumar  ',
    'name-mandala@example.test',
    'buyer'
  );
  assert.equal(mandala.name, 'Mandala Vinay Kumar');

  const multiRole = await registerAndVerify(
    'PULIPALUPULA RAMU',
    'name-ramu@example.test',
    ['farmer', 'worker']
  );
  assert.equal(multiRole.name, 'Pulipalupula Ramu');
  assert.equal(normalizePersonName('  PULIPALUPULA   RAMU  '), 'Pulipalupula Ramu');

  const login = await loginWithPassword(multiRole.email);
  const updated = await callApi('/api/auth/profile', {
    method: 'PUT',
    token: login.token,
    body: { name: '  rAMU   pULIPALUPULA  ' }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.data.user.name, 'Ramu Pulipalupula');
  assert.equal(updated.data.data.user.email, multiRole.email);
  assert.equal(updated.data.data.user.mobileNumber, multiRole.mobileNumber);

  const switchToWorker = await callApi('/api/auth/active-role', {
    method: 'PATCH',
    token: login.token,
    body: { role: 'worker' }
  });
  assert.equal(switchToWorker.status, 200);
  const workerProfile = await callApi('/api/workers/my-profile', { token: login.token });
  assert.equal(workerProfile.status, 200);
  assert.equal(workerProfile.data.data.worker.fullName, 'Ramu Pulipalupula');
  assert.equal((await loginWithPassword(multiRole.email)).user.name, 'Ramu Pulipalupula');
});

test('multi-role accounts can add and switch roles without changing tokens', async () => {
  const account = await registerAndVerify(
    'Multi Role User',
    'multi-role@example.test',
    ['farmer', 'buyer']
  );
  const login = await loginWithPassword(account.email);
  const initialRoles = await callApi('/api/auth/roles', { token: login.token });
  assert.deepEqual(initialRoles.data.data.roles, [
    { role: 'farmer', status: 'active' },
    { role: 'buyer', status: 'active' }
  ]);
  assert.equal(initialRoles.data.data.activeRole, 'farmer');

  const duplicateRole = await callApi('/api/auth/roles', {
    method: 'POST',
    token: login.token,
    body: { role: 'buyer' }
  });
  assert.equal(duplicateRole.status, 409);

  const incompleteWorker = await callApi('/api/auth/roles', {
    method: 'POST',
    token: login.token,
    body: { role: 'worker', workerProfile: { skills: ['Harvesting'] } }
  });
  assert.equal(incompleteWorker.status, 400);

  const workerProfile = await callApi('/api/auth/roles', {
    method: 'POST',
    token: login.token,
    body: {
      role: 'worker',
      workerProfile: {
        fullName: account.name,
        mobileNumber: account.mobileNumber,
        location: 'Nashik',
        skills: ['Harvesting', 'Irrigation'],
        wageType: 'daily',
        wageAmount: 125,
        experienceYears: 2,
        availableDates: [new Date().toISOString().slice(0, 10)]
      }
    }
  });
  assert.equal(workerProfile.status, 201);
  assert.deepEqual(workerProfile.data.data.user.roles, ['farmer', 'buyer', 'worker']);

  const addEquipmentOwner = await callApi('/api/auth/roles', {
    method: 'POST',
    token: login.token,
    body: { role: 'equipment_owner' }
  });
  assert.equal(addEquipmentOwner.status, 201);
  assert.deepEqual(addEquipmentOwner.data.data.user.roles, [
    'farmer',
    'buyer',
    'worker',
    'equipment_owner'
  ]);

  const switchToWorker = await callApi('/api/auth/active-role', {
    method: 'PATCH',
    token: login.token,
    body: { role: 'worker' }
  });
  assert.equal(switchToWorker.status, 200);
  assert.equal(
    (await callApi('/api/auth/profile', { token: login.token })).data.data.user.role,
    'worker'
  );

  const switchToBuyer = await callApi('/api/auth/active-role', {
    method: 'PATCH',
    token: login.token,
    body: { role: 'buyer' }
  });
  assert.equal(switchToBuyer.status, 200);
  assert.equal(
    (await callApi('/api/auth/profile', { token: login.token })).data.data.user.role,
    'buyer'
  );
  assert.equal((await callApi('/api/produce/mine', { token: login.token })).status, 403);
  const switchBackToFarmer = await callApi('/api/auth/active-role', {
    method: 'PATCH',
    token: login.token,
    body: { role: 'farmer' }
  });
  assert.equal(switchBackToFarmer.status, 200);
  assert.equal((await callApi('/api/produce/mine', { token: login.token })).status, 200);

  const adminRoleRegistration = await callApi('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Public Admin',
      email: 'public-admin@example.test',
      password: 'FarmLinkPass123',
      role: 'admin'
    }
  });
  assert.equal(adminRoleRegistration.status, 400);
  const adminLogin = await loginWithPassword('admin@example.test', 'AdminPassword123');
  const adminRoleAddition = await callApi('/api/auth/roles', {
    method: 'POST',
    token: adminLogin.token,
    body: { role: 'farmer' }
  });
  assert.equal(adminRoleAddition.status, 403);
});

test('legacy single-role accounts remain usable and incomplete workers are gated', async () => {
  const legacyUser = {
    id: randomUUID(),
    name: 'Legacy Farmer',
    email: 'legacy-farmer@example.test',
    passwordHash: await bcrypt.hash('FarmLinkPass123', 4),
    role: 'farmer',
    isVerified: true,
    isBlocked: false,
    createdAt: new Date().toISOString()
  };
  users.push(legacyUser);
  const login = await loginWithPassword(legacyUser.email);
  assert.deepEqual(login.user.roles, ['farmer']);
  assert.equal(login.user.activeRole, 'farmer');

  const incompleteWorker = {
    id: randomUUID(),
    name: 'Legacy Worker',
    email: 'legacy-worker@example.test',
    passwordHash: await bcrypt.hash('FarmLinkPass123', 4),
    role: 'worker',
    isVerified: true,
    isBlocked: false,
    createdAt: new Date().toISOString()
  };
  users.push(incompleteWorker);
  const workerLogin = await loginWithPassword(incompleteWorker.email);
  const workerRoles = await callApi('/api/auth/roles', { token: workerLogin.token });
  assert.deepEqual(workerRoles.data.data.roles, [
    { role: 'worker', status: 'profile_required' }
  ]);
  assert.equal((await callApi('/api/jobs/available', { token: workerLogin.token })).status, 409);
  const switchToIncompleteWorker = await callApi('/api/auth/active-role', {
    method: 'PATCH',
    token: workerLogin.token,
    body: { role: 'worker' }
  });
  assert.equal(switchToIncompleteWorker.status, 409);
});

test('OTP resend cooldown, invalidation, and failed-attempt limit', async () => {
  const registration = await callApi('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'OTP Test Worker',
      email: 'otp-worker@example.test',
      mobileNumber: '4155550123',
      password: 'FarmLinkPass123',
      role: 'worker',
      workerProfile: {
        fullName: 'OTP Test Worker',
        mobileNumber: '4155550123',
        location: 'Nashik',
        skills: ['Harvesting'],
        wageType: 'daily',
        wageAmount: 100,
        experienceYears: 1,
        availableDates: [new Date().toISOString().slice(0, 10)]
      }
    }
  });
  assert.equal(registration.status, 202);
  const originalVerificationId = registration.data.data.verificationId;
  const originalOtp = latestEmailOtp();

  const tooSoon = await callApi('/api/auth/register/resend-otp', {
    method: 'POST',
    body: { email: 'otp-worker@example.test' }
  });
  assert.equal(tooSoon.status, 429);

  const resentFirst = await withClockAdvanced(61_000, () =>
    callApi('/api/auth/register/resend-otp', {
      method: 'POST',
      body: { email: 'otp-worker@example.test' }
    })
  );
  assert.equal(resentFirst.status, 200);
  const oldOtpAfterResend = await callApi('/api/auth/register/verify', {
    method: 'POST',
    body: { verificationId: originalVerificationId, otp: originalOtp }
  });
  assert.equal(oldOtpAfterResend.status, 400);
  const currentVerificationId = resentFirst.data.data.verificationId;
  const currentOtp = latestEmailOtp();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const wrongOtp = attempt === 0
      ? '12345'
      : currentOtp === '000000' ? '000001' : '000000';
    const rejected = await callApi('/api/auth/register/verify', {
      method: 'POST',
      body: { verificationId: currentVerificationId, otp: wrongOtp }
    });
    assert.equal(rejected.status, 400);
    assert.equal(rejected.data.success, false);
  }

  const invalidated = await callApi('/api/auth/register/verify', {
    method: 'POST',
    body: { verificationId: currentVerificationId, otp: currentOtp }
  });
  assert.equal(invalidated.status, 400);

  const resent = await withClockAdvanced(122_000, () =>
    callApi('/api/auth/register/resend-otp', {
      method: 'POST',
      body: { email: 'otp-worker@example.test' }
    })
  );
  assert.equal(resent.status, 200);
  assert.notEqual(resent.data.data.verificationId, originalVerificationId);
  const verified = await callApi('/api/auth/register/verify', {
    method: 'POST',
    body: {
      verificationId: resent.data.data.verificationId,
      otp: latestEmailOtp()
    }
  });
  assert.equal(verified.status, 200);
});

test('password reset validates email and does not send to unregistered or unverified addresses', async () => {
  const emailCountBefore = deliveredEmails.length;
  const invalidEmail = await callApi('/api/auth/password/forgot', {
    method: 'POST',
    body: { email: 'not-an-email' }
  });
  assert.equal(invalidEmail.status, 400);
  assert.equal(deliveredEmails.length, emailCountBefore);

  const unregisteredEmail = await callApi('/api/auth/password/forgot', {
    method: 'POST',
    body: { email: 'not-registered@example.test' }
  });
  assert.equal(unregisteredEmail.status, 202);
  assert.match(unregisteredEmail.data.message, /If a verified account exists/);
  assert.equal(deliveredEmails.length, emailCountBefore);

  const registration = await callApi('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Pending Reset User',
      email: 'pending-reset@example.test',
      password: 'FarmLinkPass123',
      role: 'buyer'
    }
  });
  assert.equal(registration.status, 202);
  const emailCountAfterRegistration = deliveredEmails.length;

  const unverifiedEmail = await callApi('/api/auth/password/forgot', {
    method: 'POST',
    body: { email: 'pending-reset@example.test' }
  });
  assert.equal(unverifiedEmail.status, 202);
  assert.equal(deliveredEmails.length, emailCountAfterRegistration);
});

test('password-reset OTP is delivered and verified by email', async () => {
  const user = await registerAndVerify('Reset Test Buyer', 'reset@example.test', 'buyer');
  const emailCountBeforeReset = deliveredEmails.length;
  const resetRequest = await callApi('/api/auth/password/forgot', {
    method: 'POST',
    body: { email: user.email }
  });
  assert.equal(resetRequest.status, 202);
  assert.equal(deliveredEmails.length, emailCountBeforeReset + 1);
  assert.match(deliveredEmails.at(-1), /^From:.*Farm Connect/m);
  assert.match(deliveredEmails.at(-1), /^Subject: Farm Connect password reset code$/m);
  const resetCode = latestEmailOtp();
  assert.ok(deliveredEmails.at(-1).includes(`Your Farm Connect password reset code is ${resetCode}.`));
  assert.equal(JSON.stringify(resetRequest.data).includes(resetCode), false);
  assert.equal(Object.hasOwn(resetRequest.data.data, 'otp'), false);
  const resetResend = await callApi('/api/auth/password/forgot', {
    method: 'POST',
    body: { email: user.email }
  });
  assert.equal(resetResend.status, 202);
  assert.equal(resetResend.data.data.verificationId, resetRequest.data.data.verificationId);
  assert.equal(deliveredEmails.at(-1).match(/code is (\d{6})/)?.[1], resetCode);
  const reset = await callApi('/api/auth/password/reset', {
    method: 'POST',
    body: {
      verificationId: resetRequest.data.data.verificationId,
      otp: resetCode,
      password: 'NewFarmPass456'
    }
  });
  assert.equal(reset.status, 200);

  const oldPassword = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'FarmLinkPass123' }
  });
  assert.equal(oldPassword.status, 401);
  const newPassword = await callApi('/api/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'NewFarmPass456' }
  });
  assert.equal(newPassword.status, 200);
  const updatedUser = users.find((entry) => entry.email === user.email);
  assert.equal(await bcrypt.compare('NewFarmPass456', updatedUser.passwordHash), true);
});
