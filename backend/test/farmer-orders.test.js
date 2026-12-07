import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-farmer-order-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { orders, produceListings, users }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);
const { config } = await import('../config/env.js');

const farmerId = randomUUID();
const otherFarmerId = randomUUID();
const buyerId = randomUUID();
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, config.jwtSecret);
const buyerToken = jwt.sign({ sub: buyerId, role: 'buyer' }, config.jwtSecret);
const orderId = randomUUID();
const otherOrderId = randomUUID();
const productId = randomUUID();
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
    { id: farmerId, name: 'Farmer One', role: 'farmer', isVerified: true, isBlocked: false },
    { id: otherFarmerId, name: 'Farmer Two', role: 'farmer', isVerified: true, isBlocked: false },
    { id: buyerId, name: 'Customer One', role: 'buyer', isVerified: true, isBlocked: false }
  );
  produceListings.push({
    id: productId,
    farmerId,
    produceName: 'Tomatoes',
    unit: 'Kg',
    status: 'available'
  });
  orders.push(
    {
      id: orderId,
      orderNumber: 'FL-FARMER-ORDER',
      farmerId,
      buyerId,
      produceId: productId,
      produceName: 'Tomatoes',
      unit: 'Kg',
      quantity: 4,
      totalPrice: 200,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: otherOrderId,
      orderNumber: 'FL-OTHER-ORDER',
      farmerId: otherFarmerId,
      buyerId,
      produceId: randomUUID(),
      produceName: 'Other product',
      quantity: 1,
      totalPrice: 100,
      status: 'Delivered',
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

test('farmer orders endpoint returns only the logged-in farmer orders and updates status', async () => {
  assert.equal((await callApi('/api/orders/farmer')).status, 401);
  assert.equal((await callApi('/api/orders/farmer', { token: buyerToken })).status, 403);

  const initial = await callApi('/api/orders/farmer', { token: farmerToken });
  assert.equal(initial.status, 200);
  assert.equal(initial.data.orders.length, 1);
  assert.equal(initial.data.orders[0].id, orderId);
  assert.equal(initial.data.orders[0].customerName, 'Customer One');
  assert.equal(initial.data.orders[0].produceName, 'Tomatoes');
  assert.equal(initial.data.orders[0].unit, 'Kg');

  const updated = await callApi(`/api/orders/${orderId}/status`, {
    method: 'PATCH',
    token: farmerToken,
    body: { status: 'Confirmed' }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.order.status, 'Confirmed');
  const buyerNotifications = await callApi('/api/notifications', { token: buyerToken });
  assert.equal(buyerNotifications.data.data.unreadCount, 1);
  assert.equal(
    buyerNotifications.data.data.notifications[0].metadata.orderId,
    orderId
  );

  const refreshed = await callApi('/api/orders/farmer', { token: farmerToken });
  assert.equal(refreshed.data.orders[0].status, 'Confirmed');

  const rejectedProductId = randomUUID();
  const rejectedOrderId = randomUUID();
  produceListings.push({
    id: rejectedProductId,
    farmerId,
    produceName: 'Potatoes',
    unit: 'Kg',
    quantity: 0,
    status: 'sold'
  });
  orders.push({
    id: rejectedOrderId,
    orderNumber: 'FL-REJECTED-ORDER',
    farmerId,
    buyerId,
    produceId: rejectedProductId,
    produceName: 'Potatoes',
    quantity: 3,
    totalPrice: 300,
    status: 'Pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
  const rejected = await callApi(`/api/orders/${rejectedOrderId}/status`, {
    method: 'PATCH',
    token: farmerToken,
    body: { status: 'Rejected' }
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.order.status, 'Rejected');
  assert.equal(produceListings.find((item) => item.id === rejectedProductId).quantity, 3);
  assert.equal(produceListings.find((item) => item.id === rejectedProductId).status, 'available');
  assert.equal(orders.find((order) => order.id === rejectedOrderId).status, 'Rejected');
});
