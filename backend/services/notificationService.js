import { randomUUID } from 'node:crypto';
import { insertRecord } from '../data/repository.js';

export const createNotification = async (notification, { session } = {}) => {
  const record = {
    ...notification,
    id: randomUUID(),
    metadata: notification.metadata || {},
    isRead: false,
    readAt: null,
    createdAt: notification.createdAt || new Date().toISOString()
  };
  return insertRecord('notifications', record, { session });
};
