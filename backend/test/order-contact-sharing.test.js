import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-order-contact-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { orders, produceListings, users }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);
const { config } = await import('../config/env.js');

const farmerId = randomUUID();
const buyerId = randomUUID();
const adminId = randomUUID();
const otherUserId = randomUUID();
const orderId = randomUUID();
const cancelledOrderId = randomUUID();
const cancelledProductId = randomUUID();
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, config.jwtSecret);
const buyerToken = jwt.sign({ sub: buyerId, role: 'buyer' }, config.jwtSecret);
const adminToken = jwt.sign({ sub: adminId, role: 'admin' }, config.jwtSecret);
const otherUserToken = jwt.sign({ sub: otherUserId, role: 'buyer' }, config.jwtSecret);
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
  return {
    status: response.status,
    data: response.status === 204 ? null : await response.json()
  };
};

before(async () => {
  users.push(
    {
      id: farmerId,
      name: 'Farmer One',
      mobileNumber: '+14155550101',
      role: 'farmer',
      isVerified: true,
      isBlocked: false
    },
    {
      id: buyerId,
      name: 'Customer One',
      mobileNumber: '+14155550102',
      role: 'buyer',
      isVerified: true,
      isBlocked: false
    },
    { id: adminId, name: 'Admin', role: 'admin', isVerified: true, isBlocked: false },
    { id: otherUserId, name: 'Other User', role: 'buyer', isVerified: true, isBlocked: false }
  );
  produceListings.push({
    id: cancelledProductId,
    farmerId,
    produceName: 'Onions',
    quantity: 0,
    unit: 'Kg',
    status: 'sold'
  });
  orders.push(
    {
      id: orderId,
      orderNumber: 'FL-CONTACT-ORDER',
      farmerId,
      buyerId,
      produceId: randomUUID(),
      produceName: 'Tomatoes',
      unit: 'Kg',
      quantity: 4,
      totalPrice: 200,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: cancelledOrderId,
      orderNumber: 'FL-CANCEL-CONTACT-ORDER',
      farmerId,
      buyerId,
      produceId: cancelledProductId,
      produceName: 'Onions',
      unit: 'Kg',
      quantity: 1,
      totalPrice: 20,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  );
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())
  );
});

test('shares participant contacts after acceptance and delivers without OTP', async () => {
  const pendingForFarmer = await callApi('/api/orders/farmer', { token: farmerToken });
  assert.equal(pendingForFarmer.status, 200);
  assert.equal(pendingForFarmer.data.orders[0].contactRole, '');
  assert.equal(pendingForFarmer.data.orders[0].contactNumber, '');

  const pendingForBuyer = await callApi('/api/orders/mine', { token: buyerToken });
  assert.equal(pendingForBuyer.data.orders[0].contactRole, '');
  assert.equal(pendingForBuyer.data.orders[0].contactNumber, '');
  assert.equal((await callApi(`/api/orders/${orderId}`, { token: otherUserToken })).status, 403);

  const accepted = await callApi(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    token: farmerToken,
    body: { status: 'Accepted' }
  });
  assert.equal(accepted.data.order.status, 'Accepted');
  assert.equal(accepted.data.order.contactRole, 'customer');
  assert.equal(accepted.data.order.contactNumber, '+14155550102');

  const buyerOrders = await callApi('/api/orders/mine', { token: buyerToken });
  const acceptedBuyerOrder = buyerOrders.data.orders.find((order) => order.id === orderId);
  assert.equal(acceptedBuyerOrder.contactRole, 'farmer');
  assert.equal(acceptedBuyerOrder.contactName, 'Farmer One');
  assert.equal(acceptedBuyerOrder.contactNumber, '+14155550101');

  const adminOrder = await callApi(`/api/orders/${orderId}`, { token: adminToken });
  assert.equal(adminOrder.data.order.contactRole, '');
  assert.equal(adminOrder.data.order.contactNumber, '');

  for (const status of ['Preparing', 'Dispatched', 'Delivered']) {
    const updated = await callApi(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      token: farmerToken,
      body: { status }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.order.status, status);
    assert.equal(updated.data.order.contactNumber, '+14155550102');
    if (status === 'Delivered') assert.ok(updated.data.order.deliveredAt);
  }

  const obsoleteOtpRoute = await callApi(`/api/orders/${orderId}/delivery-otp`, {
    method: 'POST',
    token: farmerToken,
    body: { otp: '123456' }
  });
  assert.equal(obsoleteOtpRoute.status, 404);

  const buyerNotifications = await callApi('/api/notifications', { token: buyerToken });
  const dispatchNotification = buyerNotifications.data.data.notifications
    .find((item) => item.type === 'order_dispatched');
  assert.ok(dispatchNotification);
  assert.doesNotMatch(dispatchNotification.message, /OTP/i);
});

test('hides exchanged contacts after an accepted order is cancelled', async () => {
  const accepted = await callApi(`/api/orders/${cancelledOrderId}/status`, {
    method: 'PATCH',
    token: farmerToken,
    body: { status: 'Accepted' }
  });
  assert.equal(accepted.data.order.contactNumber, '+14155550102');

  const cancelled = await callApi(`/api/orders/${cancelledOrderId}/status`, {
    method: 'PATCH',
    token: buyerToken,
    body: { status: 'Cancelled' }
  });
  assert.equal(cancelled.data.order.status, 'Cancelled');
  assert.equal(cancelled.data.order.contactRole, '');
  assert.equal(cancelled.data.order.contactNumber, '');
});
