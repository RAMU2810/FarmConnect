import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-cart-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { users, produceListings, orders }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);

const buyerId = randomUUID();
const farmerId = randomUUID();
const buyerToken = jwt.sign({ sub: buyerId, role: 'buyer' }, process.env.JWT_SECRET);
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, process.env.JWT_SECRET);
const productId = randomUUID();
const secondProductId = randomUUID();
let server;
let baseUrl;

const callApi = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  return {
    status: response.status,
    data: response.status === 204 ? null : await response.json()
  };
};

before(async () => {
  users.push(
    {
      id: buyerId,
      role: 'buyer',
      isVerified: true,
      isBlocked: false
    },
    {
      id: farmerId,
      role: 'farmer',
      isVerified: true,
      isBlocked: false
    }
  );
  produceListings.push(
    {
      id: productId,
      farmerId,
      produceName: 'Tomato',
      category: 'Vegetable',
      quantity: 5,
      unit: 'kg',
      expectedPrice: 100,
      location: 'Nashik',
      imageUrl: '',
      status: 'available',
      createdAt: new Date().toISOString()
    },
    {
      id: secondProductId,
      farmerId,
      produceName: 'Onion',
      category: 'Vegetable',
      quantity: 10,
      unit: 'kg',
      expectedPrice: 40,
      location: 'Nashik',
      imageUrl: '',
      status: 'available',
      createdAt: new Date().toISOString()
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

test('buyer cart supports add, read, quantity update, removal, and transactional checkout', async () => {
  assert.equal((await callApi('/api/cart')).status, 401);
  assert.equal((await callApi('/api/cart', { token: farmerToken })).status, 403);

  const firstAdd = await callApi('/api/cart', {
    method: 'POST',
    token: buyerToken,
    body: { productId, quantity: 1 }
  });

  assert.equal(firstAdd.status, 201);
  assert.equal(firstAdd.data.items[0].name, 'Tomato');
  assert.equal(firstAdd.data.items[0].price, 100);
  assert.equal(firstAdd.data.items[0].quantity, 1);

  const duplicateAdd = await callApi('/api/cart', {
    method: 'POST',
    token: buyerToken,
    body: { productId, quantity: 1 }
  });
  assert.equal(duplicateAdd.data.items[0].quantity, 2);

  const secondAdd = await callApi('/api/cart', {
    method: 'POST',
    token: buyerToken,
    body: { productId: secondProductId, quantity: 2 }
  });
  assert.equal(secondAdd.data.items.length, 2);

  const updated = await callApi(`/api/cart/${productId}`, {
    method: 'PATCH',
    token: buyerToken,
    body: { quantity: 3 }
  });
  assert.equal(updated.data.items.find((item) => item.id === productId).quantity, 3);

  const overStock = await callApi(`/api/cart/${productId}`, {
    method: 'PATCH',
    token: buyerToken,
    body: { quantity: 6 }
  });
  assert.equal(overStock.status, 400);

  const removed = await callApi(`/api/cart/${secondProductId}`, {
    method: 'DELETE',
    token: buyerToken
  });
  assert.equal(removed.status, 204);
  assert.deepEqual((await callApi('/api/cart', { token: buyerToken })).data.items
    .map((item) => item.productId), [productId]);

  produceListings.find((item) => item.id === productId).quantity = 2;
  const stockChanged = await callApi('/api/cart/checkout', {
    method: 'POST',
    token: buyerToken,
    body: {}
  });
  assert.equal(stockChanged.status, 409);
  assert.equal((await callApi('/api/cart', { token: buyerToken })).data.items.length, 1);
  assert.equal(orders.length, 0);

  produceListings.find((item) => item.id === productId).quantity = 5;
  const checkout = await callApi('/api/cart/checkout', {
    method: 'POST',
    token: buyerToken,
    body: {}
  });
  assert.equal(checkout.status, 201);
  assert.equal(checkout.data.orders.length, 1);
  assert.equal(checkout.data.orders[0].totalPrice, 300);
  assert.equal(checkout.data.orders[0].produceName, 'Tomato');
  assert.equal(produceListings.find((item) => item.id === productId).quantity, 2);
  assert.equal((await callApi('/api/cart', { token: buyerToken })).data.items.length, 0);
  const buyerNotifications = await callApi('/api/notifications', { token: buyerToken });
  assert.equal(buyerNotifications.data.data.unreadCount, 1);
  assert.equal(
    buyerNotifications.data.data.notifications[0].metadata.orderId,
    checkout.data.orders[0].id
  );
  const farmerNotifications = await callApi('/api/notifications', { token: farmerToken });
  assert.equal(farmerNotifications.data.data.unreadCount, 1);
  assert.equal(
    farmerNotifications.data.data.notifications[0].metadata.orderId,
    checkout.data.orders[0].id
  );

  const buyerOrders = await callApi('/api/orders/mine', { token: buyerToken });
  assert.equal(buyerOrders.data.orders.length, 1);
  assert.equal(buyerOrders.data.orders[0].id, checkout.data.orders[0].id);

  const checkoutOrder = orders[0];
  assert.equal((await callApi(`/api/orders/${checkoutOrder.id}`, {
    method: 'DELETE',
    token: farmerToken
  })).status, 403);
  checkoutOrder.status = 'Confirmed';
  assert.equal((await callApi(`/api/orders/${checkoutOrder.id}`, {
    method: 'DELETE',
    token: buyerToken
  })).status, 409);

  checkoutOrder.status = 'Pending';
  const deletedOrder = await callApi(`/api/orders/${checkoutOrder.id}`, {
    method: 'DELETE',
    token: buyerToken
  });
  assert.equal(deletedOrder.status, 204);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].status, 'Cancelled');
  assert.equal(produceListings.find((item) => item.id === productId).quantity, 5);
  assert.equal(produceListings.find((item) => item.id === productId).status, 'available');
  assert.equal((await callApi('/api/orders/mine', { token: buyerToken })).data.orders.length, 1);
  assert.equal((await callApi(`/api/orders/${checkoutOrder.id}`, {
    method: 'DELETE',
    token: buyerToken
  })).status, 409);
  assert.equal(produceListings.find((item) => item.id === productId).quantity, 5);
  const cancellation = await callApi('/api/notifications', { token: farmerToken });
  assert.equal(cancellation.data.data.unreadCount, 2);
  assert.equal(
    cancellation.data.data.notifications
      .some((notification) =>
        notification.metadata.orderId === checkout.data.orders[0].id &&
        notification.type === 'order_cancelled'
      ),
    true
  );
});

test('concurrent checkouts cannot reserve more inventory than is available', async () => {
  const secondBuyerId = randomUUID();
  const thirdBuyerId = randomUUID();
  const concurrentFarmerId = randomUUID();
  const secondBuyerToken = jwt.sign({ sub: secondBuyerId, role: 'buyer' }, process.env.JWT_SECRET);
  const thirdBuyerToken = jwt.sign({ sub: thirdBuyerId, role: 'buyer' }, process.env.JWT_SECRET);
  const concurrentProductId = randomUUID();
  users.push(
    { id: secondBuyerId, role: 'buyer', isVerified: true, isBlocked: false },
    { id: thirdBuyerId, role: 'buyer', isVerified: true, isBlocked: false },
    { id: concurrentFarmerId, role: 'farmer', isVerified: true, isBlocked: false }
  );
  produceListings.push({
    id: concurrentProductId,
    farmerId: concurrentFarmerId,
    produceName: 'Carrots',
    category: 'Vegetable',
    quantity: 5,
    unit: 'kg',
    expectedPrice: 40,
    status: 'available',
    createdAt: new Date().toISOString()
  });

  for (const token of [secondBuyerToken, thirdBuyerToken]) {
    assert.equal((await callApi('/api/cart', {
      method: 'POST',
      token,
      body: { productId: concurrentProductId, quantity: 4 }
    })).status, 201);
  }

  const results = await Promise.all([secondBuyerToken, thirdBuyerToken].map((token) =>
    callApi('/api/cart/checkout', { method: 'POST', token, body: {} })
  ));
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(produceListings.find((item) => item.id === concurrentProductId).quantity, 1);
  assert.equal(orders.filter((order) => order.produceId === concurrentProductId).length, 1);
});
