import assert from 'node:assert/strict';
import process from 'node:process';
import { test } from 'node:test';
import { connectDatabase } from '../config/database.js';
import { config } from '../config/env.js';
import { models } from '../models/index.js';

test('MongoDB models cover every persisted backend collection', () => {
  assert.deepEqual(Object.keys(models).sort(), [
    'authChallenges',
    'bids',
    'bookings',
    'carts',
    'equipment',
    'jobs',
    'notifications',
    'orders',
    'otpCooldowns',
    'pendingRegistrations',
    'produceListings',
    'users',
    'workers'
  ]);
  assert.equal(models.users.schema.path('email').options.unique, true);
  assert.equal(models.users.schema.path('passwordHash').options.select, false);
  assert.equal(models.users.schema.path('skills').instance, 'Array');
  assert.equal(models.orders.schema.path('orderNumber').options.unique, true);
  assert.equal(models.orders.schema.path('deliveryOtpHash').options.select, false);
  assert.equal(models.orders.schema.path('deliveryOtpAttempts').options.default, 0);
  assert.equal(models.carts.collection.name, 'carts');
  assert.equal(models.jobs.collection.name, 'jobs');
  assert.equal(models.notifications.collection.name, 'notifications');
  assert.deepEqual(models.notifications.schema.path('type').options.enum, [
    'job_application',
    'application_withdrawn',
    'application_accepted',
    'application_rejected',
    'job_task_updated',
    'booking_requested',
    'booking_accepted',
    'booking_rejected',
    'booking_cancelled',
    'booking_completed',
    'order_created',
    'order_status_updated',
    'order_dispatched',
    'order_delivered',
    'order_cancelled',
    'bid_received',
    'bid_updated',
    'bid_withdrawn',
    'bid_accepted',
    'bid_rejected'
  ]);
  assert.equal(models.notifications.schema.path('recipientId').options.required, true);
  assert.equal(models.notifications.schema.path('isRead').options.default, false);
  assert.deepEqual(models.jobs.schema.path('status').options.enum, [
    'Open',
    'Filled',
    'Closed',
    'In Progress',
    'Completed'
  ]);
  assert.equal(models.produceListings.collection.name, 'producelistings');
  assert.equal(models.produceListings.schema.path('location').options.required, undefined);
  assert.equal(models.bookings.schema.path('startHour').instance, 'Number');
  assert.equal(models.bookings.schema.path('reservedSlots').instance, 'Array');
  assert.equal(models.bookings.schema.indexes().some(([keys, options]) =>
    keys.serviceId === 1 &&
    keys.reservedSlots === 1 &&
    options.unique === true &&
    options.partialFilterExpression.activeReservation === true
  ), true);
});

test('backend startup rejects an unset MongoDB connection string', async () => {
  const previousUri = config.mongoUri;
  config.mongoUri = '';
  try {
    await assert.rejects(connectDatabase(), /Set MONGODB_URI to a valid MongoDB connection string/);
  } finally {
    config.mongoUri = previousUri;
  }
});

test('repository does not fall back to memory when MongoDB is unavailable', async () => {
  const previousEnvironment = process.env.NODE_ENV;
  delete process.env.NODE_ENV;
  try {
    const { findRecord } = await import('../data/repository.js');
    await assert.rejects(
      findRecord('users', () => true),
      /MongoDB is not connected; refusing to use an in-memory data store/
    );
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});
