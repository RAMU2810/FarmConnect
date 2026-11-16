import { randomUUID } from 'node:crypto';
import {
  filterRecords,
  findRecord,
  insertRecord,
  updateRecord,
  updateRecords,
  withTransaction
} from '../data/repository.js';
import { createNotification } from '../services/notificationService.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';
import { requirePositiveNumber, optionalString } from '../utils/validation.js';

export const createBid = async (req, res) => {
  const listing = await findRecord('produceListings', (item) => item.id === req.body.produceId);
  if (!listing) throw notFound('Produce listing not found.');
  if (listing.status !== 'available') throw new AppError(409, 'This listing is not accepting bids.');
  const bidAmount = requirePositiveNumber(req.body.bidAmount, 'bidAmount');
  const quantity = requirePositiveNumber(req.body.quantity, 'quantity');
  if (quantity > listing.quantity) throw badRequest('Bid quantity cannot exceed the listing quantity.');
  const bid = {
    id: randomUUID(),
    produceId: listing.id,
    buyerId: req.user.id,
    bidAmount,
    quantity,
    message: optionalString(req.body.message, 'message', { max: 1000 }) || '',
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  const createdBid = await withTransaction(async (session) => {
    const created = await insertRecord('bids', bid, { session });
    await createNotification({
      recipientId: listing.farmerId,
      recipientRole: 'farmer',
      type: 'bid_received',
      message: `${req.user.name || 'A customer'} sent an offer for ${listing.produceName}.`,
      relatedId: bid.id,
      metadata: { bidId: bid.id, produceId: listing.id, status: bid.status },
      createdAt: bid.createdAt
    }, { session });
    return created;
  });
  return res.status(201).json({ bid: createdBid });
};

export const listMyBids = async (req, res) =>
  res.json({ bids: await filterRecords('bids', (bid) => bid.buyerId === req.user.id) });

export const listBidsForProduce = async (req, res) => {
  const listing = await findRecord('produceListings', (item) => item.id === req.params.produceId);
  if (!listing) throw notFound('Produce listing not found.');
  if (req.user.role !== 'admin' && listing.farmerId !== req.user.id) throw forbidden();
  const listingBids = (await filterRecords('bids', (bid) => bid.produceId === listing.id))
    .sort((a, b) => b.bidAmount - a.bidAmount);
  return res.json({
    bids: listingBids,
    highestBid: listingBids[0] || null
  });
};

export const updateBid = async (req, res) => {
  const bid = await findRecord('bids', (entry) => entry.id === req.params.id);
  if (!bid) throw notFound('Bid not found.');
  if (bid.buyerId !== req.user.id) throw forbidden();
  if (bid.status !== 'pending') throw new AppError(409, 'Only pending bids can be updated or withdrawn.');
  const listing = await findRecord('produceListings', (item) => item.id === bid.produceId);
  if (!listing || listing.status !== 'available') {
    throw new AppError(409, 'The listing is no longer available.');
  }

  if (req.body.status !== undefined) {
    if (req.body.status !== 'withdrawn' || Object.keys(req.body).some((key) => key !== 'status')) {
      throw badRequest('A pending bid can only be withdrawn by setting status to withdrawn.');
    }
    bid.status = 'withdrawn';
  } else {
    if (req.body.bidAmount !== undefined) {
      bid.bidAmount = requirePositiveNumber(req.body.bidAmount, 'bidAmount');
    }
    if (req.body.quantity !== undefined) {
      const quantity = requirePositiveNumber(req.body.quantity, 'quantity');
      if (quantity > listing.quantity) throw badRequest('Bid quantity cannot exceed the listing quantity.');
      bid.quantity = quantity;
    }
    if (req.body.message !== undefined) {
      bid.message = optionalString(req.body.message, 'message', { max: 1000 });
    }
  }
  bid.updatedAt = new Date().toISOString();
  const updatedBid = await withTransaction(async (session) => {
    const updated = await updateRecord('bids', bid.id, bid, { session });
    if (!updated) throw notFound('Bid not found.');
    await createNotification({
      recipientId: listing.farmerId,
      recipientRole: 'farmer',
      type: bid.status === 'withdrawn' ? 'bid_withdrawn' : 'bid_updated',
      message: bid.status === 'withdrawn'
        ? `A customer withdrew their offer for ${listing.produceName}.`
        : `A customer updated their offer for ${listing.produceName}.`,
      relatedId: bid.id,
      metadata: { bidId: bid.id, produceId: listing.id, status: bid.status },
      createdAt: bid.updatedAt
    }, { session });
    return updated;
  });
  return res.json({ bid: updatedBid });
};

export const decideBid = async (req, res) => {
  const bid = await findRecord('bids', (entry) => entry.id === req.params.id);
  if (!bid) throw notFound('Bid not found.');
  const listing = await findRecord('produceListings', (item) => item.id === bid.produceId);
  if (!listing) throw notFound('Produce listing not found.');
  if (listing.farmerId !== req.user.id) throw forbidden();
  if (bid.status !== 'pending') throw new AppError(409, 'Only pending bids can be accepted or rejected.');
  if (!['accepted', 'rejected'].includes(req.body.status)) {
    throw badRequest('status must be accepted or rejected.');
  }

  if (req.body.status === 'accepted') {
    if (listing.status !== 'available') throw new AppError(409, 'This listing is no longer available.');
    if (await findRecord('orders', (order) => order.produceId === listing.id)) {
      throw new AppError(409, 'An order already exists for this listing.');
    }
    bid.status = 'accepted';
    listing.status = 'closed';
    const order = {
      id: randomUUID(),
      orderNumber: `FL-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
      bidId: bid.id,
      produceId: listing.id,
      produceName: listing.produceName,
      unit: listing.unit,
      imageUrl: listing.imageUrl || '',
      farmerId: listing.farmerId,
      buyerId: bid.buyerId,
      quantity: bid.quantity,
      unitPrice: bid.bidAmount,
      totalPrice: bid.bidAmount * bid.quantity,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const otherBids = await filterRecords('bids', (otherBid) =>
      otherBid.produceId === listing.id &&
      otherBid.status === 'pending' &&
      otherBid.id !== bid.id
    );
    const createdOrder = await withTransaction(async (session) => {
      await updateRecord('bids', bid.id, { status: bid.status }, { session });
      await updateRecord('produceListings', listing.id, { status: listing.status }, { session });
      await updateRecords('bids', (otherBid) =>
        otherBid.produceId === listing.id &&
        otherBid.status === 'pending' &&
        otherBid.id !== bid.id,
      { status: 'rejected' }, { session });
      const created = await insertRecord('orders', order, { session });
      await createNotification({
        recipientId: bid.buyerId,
        recipientRole: 'buyer',
        type: 'bid_accepted',
        message: `Your offer for ${listing.produceName} was accepted and order ${order.orderNumber} was created.`,
        relatedId: bid.id,
        metadata: { bidId: bid.id, orderId: order.id, orderNumber: order.orderNumber },
        createdAt: order.createdAt
      }, { session });
      for (const otherBid of otherBids) {
        await createNotification({
          recipientId: otherBid.buyerId,
          recipientRole: 'buyer',
          type: 'bid_rejected',
          message: `Your offer for ${listing.produceName} was closed because another offer was accepted.`,
          relatedId: otherBid.id,
          metadata: { bidId: otherBid.id, produceId: listing.id, status: 'rejected' },
          createdAt: order.createdAt
        }, { session });
      }
      return created;
    });
    return res.json({ bid, order: createdOrder });
  }

  bid.status = 'rejected';
  const rejectedBid = await withTransaction(async (session) => {
    const updated = await updateRecord('bids', bid.id, { status: bid.status }, { session });
    if (!updated) throw notFound('Bid not found.');
    await createNotification({
      recipientId: bid.buyerId,
      recipientRole: 'buyer',
      type: 'bid_rejected',
      message: `Your offer for ${listing.produceName} was rejected.`,
      relatedId: bid.id,
      metadata: { bidId: bid.id, produceId: listing.id, status: bid.status }
    }, { session });
    return updated;
  });
  return res.json({ bid: rejectedBid });
};
