import {
  filterRecords,
  findRecord,
  removeRecord,
  updateRecord,
  updateRecords
} from '../data/repository.js';
import { notFound } from '../utils/errors.js';

const isOwnedNotification = (notification, user) =>
  notification.recipientId === user.id &&
    (!notification.recipientRole || notification.recipientRole === user.role) ||
  user.role === 'farmer' &&
    !notification.recipientId &&
    notification.farmerId === user.id;

const getLegacyMessage = (notification) => {
  if (notification.type === 'job_application') {
    return `${notification.workerName} applied for ${notification.jobTitle}.`;
  }
  if (notification.type === 'application_withdrawn') {
    return `${notification.workerName} withdrew their application for ${notification.jobTitle}.`;
  }
  return 'You have a new notification.';
};

const serializeNotification = (notification) => ({
  ...notification,
  message: notification.message || getLegacyMessage(notification),
  isRead: notification.isRead === true,
  readAt: notification.readAt || null,
  metadata: notification.metadata || {}
});

export const listNotifications = async (req, res) => {
  const notifications = (await filterRecords(
    'notifications',
    (notification) => isOwnedNotification(notification, req.user)
  )).sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .map(serializeNotification);
  return res.json({
    success: true,
    message: 'Notifications retrieved successfully.',
    data: {
      count: notifications.length,
      unreadCount: notifications.filter((notification) => !notification.isRead).length,
      notifications
    }
  });
};

export const markNotificationRead = async (req, res) => {
  const notification = await findRecord(
    'notifications',
    (entry) => entry.id === req.params.id
  );
  if (!notification || !isOwnedNotification(notification, req.user)) {
    throw notFound('Notification not found.');
  }
  const updated = notification.isRead
    ? notification
    : await updateRecord('notifications', notification.id, {
      isRead: true,
      readAt: new Date().toISOString()
    });
  if (!updated) throw notFound('Notification not found.');
  return res.json({
    success: true,
    message: 'Notification marked as read.',
    data: { notification: serializeNotification(updated) }
  });
};

export const markAllNotificationsRead = async (req, res) => {
  const readAt = new Date().toISOString();
  await updateRecords(
    'notifications',
    (notification) => isOwnedNotification(notification, req.user) && notification.isRead !== true,
    { isRead: true, readAt }
  );
  return res.json({
    success: true,
    message: 'All notifications marked as read.',
    data: { unreadCount: 0 }
  });
};

export const deleteNotification = async (req, res) => {
  const notification = await findRecord(
    'notifications',
    (entry) => entry.id === req.params.id
  );
  if (!notification || !isOwnedNotification(notification, req.user)) {
    throw notFound('Notification not found.');
  }
  if (!await removeRecord('notifications', notification.id)) {
    throw notFound('Notification not found.');
  }
  return res.status(204).send();
};
