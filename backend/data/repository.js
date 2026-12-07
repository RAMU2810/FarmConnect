import mongoose from 'mongoose';
import process from 'node:process';
import { models } from '../models/index.js';
import {
  authChallenges,
  bookings,
  bids,
  carts,
  equipment,
  jobs,
  notifications,
  orders,
  otpCooldowns,
  pendingRegistrations,
  produceListings,
  users,
  workers
} from './store.js';

const memoryCollections = {
  users,
  pendingRegistrations,
  authChallenges,
  otpCooldowns,
  workers,
  bookings,
  jobs,
  notifications,
  equipment,
  produceListings,
  carts,
  bids,
  orders
};

let useInMemoryRepository = false;
const transactionCallbacks = new WeakMap();

export const enableInMemoryRepositoryForTests = () => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('The in-memory repository is only available to tests.');
  }
  useInMemoryRepository = true;
};

const isInMemoryRepository = () => {
  if (useInMemoryRepository) return true;
  if (mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB is not connected; refusing to use an in-memory data store.');
  }
  return false;
};

export const withTransaction = async (callback) => {
  if (isInMemoryRepository()) return callback(undefined);

  const session = await mongoose.startSession();
  const callbacks = [];
  transactionCallbacks.set(session, callbacks);
  try {
    let result;
    await session.withTransaction(async () => {
      callbacks.length = 0;
      result = await callback(session);
    });
    for (const afterCommit of callbacks) await afterCommit();
    return result;
  } finally {
    transactionCallbacks.delete(session);
    await session.endSession();
  }
};

export const afterTransactionCommit = (callback, { session } = {}) => {
  const callbacks = session && transactionCallbacks.get(session);
  if (callbacks) callbacks.push(callback);
  else callback();
};

const serializeRecord = (record) => {
  if (!record) return null;
  const value = { ...record };
  delete value._id;
  return value;
};
const getCollection = (name) => {
  const collection = memoryCollections[name];
  if (!collection) throw new Error(`Unknown repository collection: ${name}`);
  return collection;
};

export const listRecords = async (name, { includeSecrets = false, session } = {}) => {
  if (!isInMemoryRepository()) {
    const query = models[name].find();
    if (includeSecrets) query.select('+passwordHash +otpHash');
    if (includeSecrets && name === 'orders') query.select('+deliveryOtpHash');
    if (session) query.session(session);
    return (await query.lean()).map(serializeRecord);
  }
  return [...getCollection(name)];
};

export const findRecord = async (name, predicate, options) =>
  (await listRecords(name, options)).find(predicate) || null;

export const filterRecords = async (name, predicate, options) =>
  (await listRecords(name, options)).filter(predicate);

export const findRecordsByIds = async (name, ids) => {
  const requestedIds = new Set(ids);
  if (requestedIds.size === 0) return [];
  if (!isInMemoryRepository()) {
    const records = await models[name].find({ id: { $in: [...requestedIds] } }).lean();
    return records.map(serializeRecord);
  }
  return getCollection(name).filter((record) => requestedIds.has(record.id));
};

export const insertRecord = async (name, record, { session } = {}) => {
  if (!isInMemoryRepository()) {
    const [created] = await models[name].create([record], session ? { session } : {});
    return serializeRecord(created.toObject());
  }
  getCollection(name).push(record);
  return record;
};

export const updateRecord = async (name, id, updates, { session } = {}) => {
  if (!isInMemoryRepository()) {
    const updated = await models[name].findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true, runValidators: true, ...(session ? { session } : {}) }
    ).lean();
    return serializeRecord(updated);
  }
  const record = getCollection(name).find((entry) => entry.id === id);
  if (!record) return null;
  Object.assign(record, updates);
  return record;
};

export const updateOrderIfStatus = async (id, expectedStatus, updates, { session } = {}) => {
  if (!isInMemoryRepository()) {
    const filter = { id, status: expectedStatus };
    const updated = await models.orders.findOneAndUpdate(
      filter,
      { $set: updates },
      { new: true, runValidators: true, ...(session ? { session } : {}) }
    ).lean();
    return serializeRecord(updated);
  }
  const order = orders.find((entry) => entry.id === id);
  if (!order || order.status !== expectedStatus) return null;
  Object.assign(order, updates);
  return order;
};

export const reserveProduceInventory = async (id, quantity, { session } = {}) => {
  const updatedAt = new Date().toISOString();
  if (!isInMemoryRepository()) {
    const remaining = { $subtract: ['$quantity', quantity] };
    const updated = await models.produceListings.findOneAndUpdate(
      { id, status: 'available', quantity: { $gte: quantity } },
      [{
        $set: {
          quantity: remaining,
          status: { $cond: [{ $eq: [remaining, 0] }, 'sold', 'available'] },
          updatedAt
        }
      }],
      { new: true, updatePipeline: true, ...(session ? { session } : {}) }
    ).lean();
    return serializeRecord(updated);
  }
  const listing = produceListings.find((entry) =>
    entry.id === id && entry.status === 'available' && entry.quantity >= quantity
  );
  if (!listing) return null;
  listing.quantity -= quantity;
  listing.status = listing.quantity === 0 ? 'sold' : 'available';
  listing.updatedAt = updatedAt;
  return listing;
};

export const restoreProduceInventory = async (id, quantity, { session } = {}) => {
  const updatedAt = new Date().toISOString();
  if (!isInMemoryRepository()) {
    const updated = await models.produceListings.findOneAndUpdate(
      { id, status: { $in: ['available', 'sold', 'closed'] } },
      [{
        $set: {
          quantity: { $add: ['$quantity', quantity] },
          status: 'available',
          updatedAt
        }
      }],
      { new: true, updatePipeline: true, ...(session ? { session } : {}) }
    ).lean();
    return serializeRecord(updated);
  }
  const listing = produceListings.find((entry) =>
    entry.id === id && ['available', 'sold', 'closed'].includes(entry.status)
  );
  if (!listing) return null;
  listing.quantity += quantity;
  listing.status = 'available';
  listing.updatedAt = updatedAt;
  return listing;
};

export const updateRecords = async (name, predicate, updates, { session } = {}) => {
  const records = (await listRecords(name, { session })).filter(predicate);
  if (isInMemoryRepository()) {
    for (const record of records) Object.assign(record, updates);
    return records.length;
  }
  if (!records.length) return 0;
  const result = await models[name].updateMany(
    { id: { $in: records.map((record) => record.id) } },
    { $set: updates },
    { runValidators: true, ...(session ? { session } : {}) }
  );
  return result.modifiedCount;
};

export const removeRecord = async (name, id, { session } = {}) => {
  if (!isInMemoryRepository()) {
    const result = await models[name].deleteOne(
      { id },
      session ? { session } : {}
    );
    return result.deletedCount > 0;
  }
  const collection = getCollection(name);
  const index = collection.findIndex((entry) => entry.id === id);
  if (index < 0) return false;
  collection.splice(index, 1);
  return true;
};

export const removeRecords = async (name, predicate) => {
  const records = (await listRecords(name)).filter(predicate);
  if (isInMemoryRepository()) {
    const collection = getCollection(name);
    const ids = new Set(records.map((record) => record.id));
    for (let index = collection.length - 1; index >= 0; index -= 1) {
      if (ids.has(collection[index].id)) collection.splice(index, 1);
    }
    return records.length;
  }
  if (!records.length) return 0;
  const result = await models[name].deleteMany({
    id: { $in: records.map((record) => record.id) }
  });
  return result.deletedCount;
};
