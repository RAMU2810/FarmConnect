import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-dashboard-tests';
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
const otherBuyerId = randomUUID();
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, config.jwtSecret);
const workerToken = jwt.sign({ sub: buyerId, role: 'worker' }, config.jwtSecret);
const now = new Date().toISOString();
const ownProductId = randomUUID();
const otherProductId = randomUUID();
const ownOrderIds = [randomUUID(), randomUUID(), randomUUID()];
const otherOrderId = randomUUID();

let server;
let baseUrl;

const callApi = async (path, token) => {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  return { status: response.status, data: await response.json() };
};

before(async () => {
  users.push(
    { id: farmerId, name: 'Dashboard Farmer', role: 'farmer', isVerified: true, isBlocked: false },
    { id: otherFarmerId, name: 'Other Farmer', role: 'farmer', isVerified: true, isBlocked: false },
    { id: buyerId, name: 'First Customer', role: 'buyer', isVerified: true, isBlocked: false },
    { id: otherBuyerId, name: 'Second Customer', role: 'buyer', isVerified: true, isBlocked: false }
  );
  produceListings.push(
    { id: ownProductId, farmerId, produceName: 'Tomatoes', status: 'available' },
    { id: randomUUID(), farmerId, produceName: 'Tomatoes', status: 'sold' },
    { id: randomUUID(), farmerId, produceName: 'Rice', status: 'available' },
    { id: otherProductId, farmerId: otherFarmerId, produceName: 'Other crop' }
  );
  orders.push(
    {
      id: ownOrderIds[0], orderNumber: 'FL-OWN-1', farmerId, buyerId,
      produceId: ownProductId, produceName: 'Tomatoes', totalPrice: 125,
      status: 'Pending', createdAt: now
    },
    {
      id: ownOrderIds[1], orderNumber: 'FL-OWN-2', farmerId, buyerId: otherBuyerId,
      produceId: ownProductId, produceName: 'Tomatoes', totalPrice: 50,
      status: 'Delivered', createdAt: now
    },
    {
      id: ownOrderIds[2], orderNumber: 'FL-OWN-3', farmerId, buyerId,
      produceId: ownProductId, produceName: 'Tomatoes', totalPrice: 100,
      status: 'Cancelled', createdAt: now
    },
    {
      id: otherOrderId, orderNumber: 'FL-OTHER', farmerId: otherFarmerId, buyerId,
      produceId: otherProductId, produceName: 'Other crop', totalPrice: 10000,
      status: 'Delivered', createdAt: now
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

test('farmer dashboard metrics are scoped and reflect current records', async () => {
  assert.equal((await callApi('/api/analytics/farmer-dashboard')).status, 401);
  assert.equal((await callApi('/api/analytics/farmer-dashboard', workerToken)).status, 403);

  const firstResult = await callApi('/api/analytics/farmer-dashboard', farmerToken);
  assert.equal(firstResult.status, 200);
  const first = firstResult.data.dashboard;
  assert.equal(first.totalProducts, 3);
  assert.equal(first.totalOrders, 3);
  assert.equal(first.totalEarnings, 175);
  assert.equal(first.totalCustomers, 2);
  assert.equal(first.weekTotal, 175);
  assert.deepEqual(
    first.productSummary.map(({ name, listings }) => [name, listings]),
    [['Tomatoes', 2], ['Rice', 1]]
  );
  assert.equal(first.recentOrders.length, 3);
  assert.equal(first.recentOrders.some((order) => order.id === otherOrderId), false);
  assert.equal(first.recentOrders.find((order) => order.id === ownOrderIds[0]).customerName, 'First Customer');

  orders[0].status = 'Cancelled';
  orders.splice(1, 1);
  produceListings.splice(
    produceListings.findIndex((product) => product.id === ownProductId),
    1
  );

  const updatedResult = await callApi('/api/analytics/farmer-dashboard', farmerToken);
  const updated = updatedResult.data.dashboard;
  assert.equal(updated.totalProducts, 2);
  assert.equal(updated.totalOrders, 2);
  assert.equal(updated.totalEarnings, 0);
  assert.equal(updated.totalCustomers, 1);
  assert.equal(updated.weekTotal, 0);
});
