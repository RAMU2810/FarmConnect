import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-notification-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests, updateRecord } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [
  { default: app },
  { users },
  { createNotification, setNotificationSocketServer },
  { config }
] = await Promise.all([
  import('../app.js'),
  import('../data/store.js'),
  import('../services/notificationService.js'),
  import('../config/env.js')
]);

const recipients = [
  { id: randomUUID(), role: 'farmer' },
  { id: randomUUID(), role: 'buyer' },
  { id: randomUUID(), role: 'equipment_owner' },
  { id: randomUUID(), role: 'worker' }
];
const tokens = new Map(recipients.map((user) => [
  user.role,
  jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret)
]));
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
  users.push(...recipients.map((user) => ({
    ...user,
    isVerified: true,
    isBlocked: false
  })));
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())
  );
});

test('notification APIs are role-scoped and support read, mark-all, and delete', async () => {
  assert.equal((await callApi('/api/notifications')).status, 401);
  const [farmer, buyer, equipmentOwner, worker] = recipients;
  const farmerUnread = await createNotification({
    recipientId: farmer.id,
    recipientRole: farmer.role,
    type: 'order_created',
    message: 'A new order was placed.'
  });

  const farmerRead = await createNotification({
    recipientId: farmer.id,
    recipientRole: farmer.role,
    type: 'job_application',
    message: 'A worker applied for the job.'
  });
  await updateRecord('notifications', farmerRead.id, {
    isRead: true,
    readAt: new Date().toISOString()
  });
  await createNotification({
    recipientId: buyer.id,
    recipientRole: buyer.role,
    type: 'bid_accepted',
    message: 'Your offer was accepted.'
  });
  await createNotification({
    recipientId: equipmentOwner.id,
    recipientRole: equipmentOwner.role,
    type: 'booking_requested',
    message: 'A booking was requested.'
  });
  await createNotification({
    recipientId: worker.id,
    recipientRole: worker.role,
    type: 'application_accepted',
    message: 'Your application was accepted.'
  });

  const farmerList = await callApi('/api/notifications', { token: tokens.get('farmer') });
  assert.equal(farmerList.status, 200);
  assert.equal(farmerList.data.data.count, 2);
  assert.equal(farmerList.data.data.unreadCount, 1);
  assert.equal(
    farmerList.data.data.notifications.find((notification) => notification.id === farmerUnread.id).message,
    'A new order was placed.'
  );

  for (const role of ['buyer', 'equipment_owner', 'worker']) {
    const result = await callApi('/api/notifications', { token: tokens.get(role) });
    assert.equal(result.status, 200);
    assert.equal(result.data.data.count, 1);
    assert.equal(result.data.data.notifications[0].recipientRole, role);
  }

  assert.equal((await callApi(`/api/notifications/${farmerUnread.id}/read`, {
    method: 'PATCH',
    token: tokens.get('buyer'),
    body: {}
  })).status, 404);
  const marked = await callApi(`/api/notifications/${farmerUnread.id}/read`, {
    method: 'PATCH',
    token: tokens.get('farmer'),
    body: {}
  });
  assert.equal(marked.status, 200);
  assert.equal(marked.data.data.notification.isRead, true);
  assert.ok(marked.data.data.notification.readAt);

  const markAll = await callApi('/api/notifications/read-all', {
    method: 'PATCH',
    token: tokens.get('farmer'),
    body: {}
  });
  assert.equal(markAll.status, 200);
  assert.equal(markAll.data.data.unreadCount, 0);

  assert.equal((await callApi(`/api/notifications/${farmerUnread.id}`, {
    method: 'DELETE',
    token: tokens.get('buyer')
  })).status, 404);
  assert.equal((await callApi(`/api/notifications/${farmerUnread.id}`, {
    method: 'DELETE',
    token: tokens.get('farmer')
  })).status, 204);
  assert.equal((await callApi('/api/notifications', {
    token: tokens.get('farmer')
  })).data.data.count, 1);
  assert.equal((await callApi('/api/notifications', {
    token: tokens.get('buyer')
  })).data.data.unreadCount, 1);
});

test('new persisted notifications are emitted only to their recipient room', async () => {
  const emitted = [];
  setNotificationSocketServer({
    to: (room) => ({
      emit: (event, notification) => emitted.push({ room, event, notification })
    })
  });
  const notification = await createNotification({
    recipientId: recipients[0].id,
    recipientRole: recipients[0].role,
    type: 'order_dispatched',
    message: 'A customer order was dispatched.'
  });
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].room, `user:${recipients[0].id}`);
  assert.equal(emitted[0].event, 'notification:new');
  assert.equal(emitted[0].notification.id, notification.id);
  setNotificationSocketServer(null);
});
