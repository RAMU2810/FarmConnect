import { randomUUID } from 'node:crypto';
import { afterTransactionCommit, insertRecord } from '../data/repository.js';

let socketServer;

export const setNotificationSocketServer = (io) => {
  socketServer = io;
};

export const createNotification = async (notification, { session } = {}) => {
  const record = {
    ...notification,
    id: randomUUID(),
    metadata: notification.metadata || {},
    isRead: false,
    readAt: null,
    createdAt: notification.createdAt || new Date().toISOString()
  };
  const created = await insertRecord('notifications', record, { session });
  afterTransactionCommit(() => {
    socketServer?.to(`user:${record.recipientId}`).emit('notification:new', created);
  }, { session });
  return created;
};
