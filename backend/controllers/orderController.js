import {
  filterRecords,
  findRecord,
  removeRecord,
  updateRecord,
  withTransaction
} from '../data/repository.js';
import { createNotification } from '../services/notificationService.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';

const transitions = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Shipped'],
  Shipped: ['Delivered'],
  Delivered: [],
  Cancelled: []
};

export const listMyOrders = async (req, res) => {
  const userOrders = await filterRecords('orders',
    (order) => order.buyerId === req.user.id || order.farmerId === req.user.id
  );
  const produceIds = new Set(userOrders.map((order) => order.produceId));
  const listings = await filterRecords(
    'produceListings',
    (listing) => produceIds.has(listing.id)
  );
  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  return res.json({
    orders: userOrders.map((order) => {
      const listing = listingById.get(order.produceId);
      return {
        ...order,
        produceName: order.produceName || listing?.produceName || 'Product unavailable',
        unit: order.unit || listing?.unit || '',
        imageUrl: order.imageUrl || listing?.imageUrl || ''
      };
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
    orders: userOrders.map((order) => ({
      ...order,
      produceName: order.produceName || listingById.get(order.produceId)?.produceName || 'Product unavailable',
      unit: order.unit || listingById.get(order.produceId)?.unit || '',
      customerName: buyerById.get(order.buyerId)?.name || 'Customer unavailable'
    }))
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
  return res.json({ order });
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
      ? ['Confirmed', 'Processing', 'Shipped'].includes(nextStatus)
      : nextStatus === 'Cancelled';
    if (!permitted) throw forbidden('Only the farmer can advance fulfillment, and only the buyer can cancel.');
  }
  if (!transitions[order.status].includes(nextStatus)) {
    throw new AppError(409, `Order cannot transition from ${order.status} to ${nextStatus}.`);
  }
  const updatedAt = new Date().toISOString();
  const updatedOrder = await withTransaction(async (session) => {
    const updated = await updateRecord('orders', order.id, {
      status: nextStatus,
      updatedAt
    }, { session });
    if (!updated) throw notFound('Order not found.');

    const recipients = req.user.role === 'admin'
      ? [
        { id: order.farmerId, role: 'farmer' },
        { id: order.buyerId, role: 'buyer' }
      ]
      : isFarmer
        ? [{ id: order.buyerId, role: 'buyer' }]
        : [{ id: order.farmerId, role: 'farmer' }];
    const message = nextStatus === 'Cancelled'
      ? `Order ${order.orderNumber} for ${order.produceName || 'your product'} was cancelled.`
      : `Order ${order.orderNumber} status changed to ${nextStatus}.`;
    for (const recipient of recipients) {
      if (recipient.id === req.user.id) continue;
      await createNotification({
        recipientId: recipient.id,
        recipientRole: recipient.role,
        type: nextStatus === 'Cancelled' ? 'order_cancelled' : 'order_status_updated',
        message,
        relatedId: order.id,
        metadata: { orderId: order.id, orderNumber: order.orderNumber, status: nextStatus },
        createdAt: updatedAt
      }, { session });
    }
    return updated;
  });
  return res.json({ order: updatedOrder });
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
      throw new AppError(409, 'Only pending cart orders can be deleted.');
    }

    const listing = await findRecord(
      'produceListings',
      (item) => item.id === order.produceId,
      { session }
    );
    if (!listing) throw notFound('The product for this order no longer exists.');
    await updateRecord('produceListings', listing.id, {
      quantity: listing.quantity + order.quantity,
      status: 'available'
    }, { session });
    await removeRecord('orders', order.id, { session });
    await createNotification({
      recipientId: order.farmerId,
      recipientRole: 'farmer',
      type: 'order_cancelled',
      message: `Order ${order.orderNumber} for ${order.produceName || listing.produceName} was cancelled.`,
      relatedId: order.id,
      metadata: { orderId: order.id, orderNumber: order.orderNumber, status: 'Cancelled' }
    }, { session });
  });
  return res.status(204).send();
};
