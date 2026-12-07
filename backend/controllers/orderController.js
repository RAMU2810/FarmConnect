import {
  filterRecords,
  findRecord,
  restoreProduceInventory,
  updateOrderIfStatus,
  withTransaction
} from '../data/repository.js';
import { createNotification } from '../services/notificationService.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';

const transitions = {
  Pending: ['Accepted', 'Rejected', 'Confirmed', 'Cancelled'],
  Accepted: ['Preparing', 'Cancelled'],
  Confirmed: ['Preparing', 'Processing', 'Cancelled'],
  Preparing: ['Dispatched', 'Cancelled'],
  Processing: ['Dispatched', 'Shipped', 'Cancelled'],
  Shipped: ['Dispatched'],
  Dispatched: ['Delivered'],
  Rejected: [],
  Delivered: [],
  Cancelled: []
};

const contactSharingStatuses = new Set([
  'Accepted',
  'Confirmed',
  'Preparing',
  'Processing',
  'Shipped',
  'Dispatched',
  'Delivered'
]);

const publicOrder = (order) => {
  if (!order) return order;
  const result = { ...order };
  for (const field of [
    'deliveryOtpHash',
    'deliveryOtpSalt',
    'deliveryOtpAttempts',
    'deliveryOtpExpiresAt',
    'deliveryOtpDispatching'
  ]) delete result[field];
  return result;
};

const getCounterpartyId = (order, user) => {
  if (user.role === 'farmer' && order.farmerId === user.id) return order.buyerId;
  if (user.role === 'buyer' && order.buyerId === user.id) return order.farmerId;
  return null;
};

const serializeOrderForUser = (order, user, usersById = new Map()) => {
  const counterpartyId = getCounterpartyId(order, user);
  const counterparty = counterpartyId ? usersById.get(counterpartyId) : null;
  const canShareContact = Boolean(
    counterpartyId && contactSharingStatuses.has(order.status)
  );
  return publicOrder({
    ...order,
    ...(user.role === 'farmer'
      ? { customerName: counterparty?.name || order.customerName || 'Customer unavailable' }
      : {}),
    contactName: canShareContact ? counterparty?.name || '' : '',
    contactNumber: canShareContact ? counterparty?.mobileNumber || '' : '',
    contactRole: canShareContact ? (user.role === 'farmer' ? 'customer' : 'farmer') : ''
  });
};

const notifyOrderStatus = async (order, status, actorId, session) => {
  const recipients = [
    { id: order.farmerId, role: 'farmer' },
    { id: order.buyerId, role: 'buyer' }
  ];
  const notificationType = status === 'Cancelled'
    ? 'order_cancelled'
    : status === 'Dispatched'
      ? 'order_dispatched'
      : status === 'Delivered'
        ? 'order_delivered'
        : 'order_status_updated';
  const message = status === 'Cancelled'
    ? `Order ${order.orderNumber} for ${order.produceName || 'your product'} was cancelled.`
    : status === 'Dispatched'
      ? `Order ${order.orderNumber} has been dispatched. Contact the farmer using the number shown in your accepted order.`
      : status === 'Delivered'
        ? `Order ${order.orderNumber} was marked as delivered.`
        : `Order ${order.orderNumber} status changed to ${status}.`;

  for (const recipient of recipients) {
    if (recipient.id === actorId) continue;
    await createNotification({
      recipientId: recipient.id,
      recipientRole: recipient.role,
      type: notificationType,
      message,
      relatedId: order.id,
      metadata: { orderId: order.id, orderNumber: order.orderNumber, status },
      createdAt: new Date().toISOString()
    }, { session });
  }
};

export const listMyOrders = async (req, res) => {
  const userOrders = await filterRecords('orders',
    (order) => order.buyerId === req.user.id || order.farmerId === req.user.id
  );
  const produceIds = new Set(userOrders.map((order) => order.produceId));
  const counterpartIds = new Set(userOrders
    .map((order) => getCounterpartyId(order, req.user))
    .filter(Boolean));
  const [listings, counterpartUsers] = await Promise.all([
    filterRecords('produceListings', (listing) => produceIds.has(listing.id)),
    filterRecords('users', (user) => counterpartIds.has(user.id))
  ]);
  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  const usersById = new Map(counterpartUsers.map((user) => [user.id, user]));
  return res.json({
    orders: userOrders.map((order) => {
      const listing = listingById.get(order.produceId);
      return serializeOrderForUser({
        ...order,
        produceName: order.produceName || listing?.produceName || 'Product unavailable',
        unit: order.unit || listing?.unit || '',
        imageUrl: order.imageUrl || listing?.imageUrl || ''
      }, req.user, usersById);
    })
  });
};

export const listFarmerOrders = async (req, res) => {
  const userOrders = (await filterRecords(
    'orders',
    (order) => order.farmerId === req.user.id
  )).sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  const produceIds = new Set(userOrders.map((order) => order.produceId));
  const buyerIds = new Set(userOrders.map((order) => order.buyerId));
  const [listings, buyers] = await Promise.all([
    filterRecords('produceListings', (listing) => produceIds.has(listing.id)),
    filterRecords('users', (user) => buyerIds.has(user.id))
  ]);
  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  const buyerById = new Map(buyers.map((buyer) => [buyer.id, buyer]));

  return res.json({
    orders: userOrders.map((order) => serializeOrderForUser({
      ...order,
      produceName: order.produceName || listingById.get(order.produceId)?.produceName || 'Product unavailable',
      unit: order.unit || listingById.get(order.produceId)?.unit || ''
    }, req.user, buyerById))
  });
};

export const getOrder = async (req, res) => {
  const order = await findRecord('orders',
    (entry) => entry.id === req.params.id || entry.orderNumber === req.params.id
  );
  if (!order) throw notFound('Order not found.');
  if (
    req.user.role !== 'admin' &&
    order.buyerId !== req.user.id &&
    order.farmerId !== req.user.id
  ) throw forbidden();
  const counterpartId = getCounterpartyId(order, req.user);
  const counterpart = counterpartId
    ? await findRecord('users', (user) => user.id === counterpartId)
    : null;
  return res.json({
    order: serializeOrderForUser(
      order,
      req.user,
      counterpart ? new Map([[counterpart.id, counterpart]]) : new Map()
    )
  });
};

export const updateOrderStatus = async (req, res) => {
  const order = await findRecord('orders', (entry) => entry.id === req.params.id);
  if (!order) throw notFound('Order not found.');
  const nextStatus = req.body.status;
  if (!Object.hasOwn(transitions, nextStatus)) {
    throw badRequest(`status must be one of: ${Object.keys(transitions).join(', ')}.`);
  }

  const isFarmer = req.user.id === order.farmerId;
  const isBuyer = req.user.id === order.buyerId;
  if (req.user.role !== 'admin' && !isFarmer && !isBuyer) throw forbidden();
  if (req.user.role !== 'admin') {
    const permitted = isFarmer
      ? ['Accepted', 'Rejected', 'Preparing', 'Dispatched', 'Delivered', 'Confirmed', 'Processing', 'Shipped'].includes(nextStatus)
      : nextStatus === 'Cancelled';
    if (!permitted) throw forbidden('Only the farmer can advance fulfillment, and only the buyer can cancel.');
  }
  if (!(transitions[order.status] || []).includes(nextStatus)) {
    throw new AppError(409, `Order cannot transition from ${order.status} to ${nextStatus}.`);
  }

  const updatedOrder = await withTransaction(async (session) => {
    const now = new Date();
    const updates = {
      status: nextStatus,
      deliveryOtpHash: '',
      deliveryOtpSalt: '',
      deliveryOtpAttempts: 0,
      deliveryOtpExpiresAt: null,
      deliveryOtpDispatching: false,
      updatedAt: now.toISOString()
    };
    if (nextStatus === 'Delivered') updates.deliveredAt = now;
    const updated = await updateOrderIfStatus(order.id, order.status, {
      ...updates
    }, { session });
    if (!updated) throw new AppError(409, 'The order changed. Refresh the page and try again.');

    if (nextStatus === 'Cancelled' || nextStatus === 'Rejected') {
      const listing = await restoreProduceInventory(order.produceId, order.quantity, { session });
      if (!listing) throw new AppError(409, 'The product record is unavailable; inventory could not be restored.');
    }
    await notifyOrderStatus(updated, nextStatus, req.user.id, session);
    return updated;
  });
  const counterpartId = getCounterpartyId(updatedOrder, req.user);
  const counterpart = counterpartId
    ? await findRecord('users', (user) => user.id === counterpartId)
    : null;
  return res.json({
    order: serializeOrderForUser(
      updatedOrder,
      req.user,
      counterpart ? new Map([[counterpart.id, counterpart]]) : new Map()
    )
  });
};

export const deleteMyOrder = async (req, res) => {
  await withTransaction(async (session) => {
    const order = await findRecord(
      'orders',
      (entry) => entry.id === req.params.id,
      { session }
    );
    if (!order) throw notFound('Order not found.');
    if (order.buyerId !== req.user.id) throw forbidden();
    if (order.status !== 'Pending' || order.bidId) {
      throw new AppError(409, 'Use the order cancellation action for this order.');
    }
    const cancelled = await updateOrderIfStatus(order.id, 'Pending', {
      status: 'Cancelled',
      updatedAt: new Date().toISOString()
    }, { session });
    if (!cancelled) throw new AppError(409, 'The order changed. Refresh the page and try again.');
    const listing = await restoreProduceInventory(order.produceId, order.quantity, { session });
    if (!listing) throw new AppError(409, 'The product record is unavailable; inventory could not be restored.');
    await notifyOrderStatus(cancelled, 'Cancelled', req.user.id, session);
  });
  return res.status(204).send();
};
