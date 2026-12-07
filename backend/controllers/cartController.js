import { randomUUID } from 'node:crypto';
import {
  filterRecords,
  findRecord,
  insertRecord,
  reserveProduceInventory,
  updateRecord,
  withTransaction
} from '../data/repository.js';
import { createNotification } from '../services/notificationService.js';
import { AppError, badRequest, notFound } from '../utils/errors.js';
import { requirePositiveNumber, requireString } from '../utils/validation.js';

const getCartItems = async (items = []) => {
  const productIds = new Set(items.map((item) => item.productId));
  const listings = await filterRecords(
    'produceListings',
    (product) => productIds.has(product.id)
  );
  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  return items.map((item) => {
    const listing = listingById.get(item.productId);
    return {
      id: item.productId,
      productId: item.productId,
      name: listing?.produceName || 'Product unavailable',
      category: listing?.category || '',
      price: listing?.expectedPrice || 0,
      unit: listing?.unit || '',
      image: listing?.imageUrl || '',
      quantity: item.quantity,
      availableQuantity: listing?.quantity || 0,
      available: Boolean(
        listing &&
        listing.status === 'available' &&
        listing.quantity >= item.quantity
      )
    };
  });
};

const ensureListingAvailable = async (productId, session) => {
  const listing = await findRecord(
    'produceListings',
    (item) => item.id === productId,
    { session }
  );
  if (!listing || listing.status !== 'available') {
    throw notFound('This product is no longer available.');
  }
  return listing;
};

export const getMyCart = async (req, res) => {
  const cart = await findRecord('carts', (entry) => entry.buyerId === req.user.id);
  return res.json({ items: await getCartItems(cart?.items) });
};

export const addCartItem = async (req, res) => {
  const productId = requireString(req.body?.productId, 'productId', { max: 100 });
  const quantity = req.body?.quantity === undefined
    ? 1
    : requirePositiveNumber(req.body.quantity, 'quantity');
  const items = await withTransaction(async (session) => {
    const listing = await ensureListingAvailable(productId, session);
    const existingCart = await findRecord(
      'carts',
      (entry) => entry.buyerId === req.user.id,
      { session }
    );
    const cart = existingCart || {
      id: req.user.id,
      buyerId: req.user.id,
      items: []
    };
    const existingItem = cart.items.find((item) => item.productId === productId);
    const nextQuantity = (existingItem?.quantity || 0) + quantity;
    if (nextQuantity > listing.quantity) {
      throw badRequest(`Only ${listing.quantity} ${listing.unit} of this product are available.`);
    }

    const updatedItems = existingItem
      ? cart.items.map((item) => item.productId === productId
        ? { productId, quantity: nextQuantity }
        : item)
      : [...cart.items, { productId, quantity }];
    const updatedAt = new Date().toISOString();
    if (existingCart) {
      await updateRecord('carts', cart.id, { items: updatedItems, updatedAt }, { session });
    } else {
      await insertRecord('carts', {
        ...cart,
        items: updatedItems,
        updatedAt
      }, { session });
    }
    return updatedItems;
  });
  return res.status(201).json({ items: await getCartItems(items) });
};

export const updateCartItem = async (req, res) => {
  const productId = requireString(req.params.productId, 'productId', { max: 100 });
  const quantity = requirePositiveNumber(req.body?.quantity, 'quantity');
  const items = await withTransaction(async (session) => {
    const cart = await findRecord(
      'carts',
      (entry) => entry.buyerId === req.user.id,
      { session }
    );
    if (!cart || !cart.items.some((item) => item.productId === productId)) {
      throw notFound('Cart item not found.');
    }

    const listing = await ensureListingAvailable(productId, session);
    if (quantity > listing.quantity) {
      throw badRequest(`Only ${listing.quantity} ${listing.unit} of this product are available.`);
    }
    const updatedItems = cart.items.map((item) =>
      item.productId === productId ? { productId, quantity } : item
    );
    await updateRecord('carts', cart.id, {
      items: updatedItems,
      updatedAt: new Date().toISOString()
    }, { session });
    return updatedItems;
  });
  return res.json({ items: await getCartItems(items) });
};

export const removeCartItem = async (req, res) => {
  const productId = requireString(req.params.productId, 'productId', { max: 100 });
  await withTransaction(async (session) => {
    const cart = await findRecord(
      'carts',
      (entry) => entry.buyerId === req.user.id,
      { session }
    );
    if (!cart) return;
    const items = cart.items.filter((item) => item.productId !== productId);
    if (items.length !== cart.items.length) {
      await updateRecord('carts', cart.id, {
        items,
        updatedAt: new Date().toISOString()
      }, { session });
    }
  });
  return res.status(204).send();
};

export const checkoutCart = async (req, res) => {
  const orders = await withTransaction(async (session) => {
    const cart = await findRecord(
      'carts',
      (entry) => entry.buyerId === req.user.id,
      { session }
    );
    if (!cart?.items.length) throw badRequest('Your cart is empty.');

    const cartItems = new Map();
    for (const item of cart.items) {
      cartItems.set(
        item.productId,
        (cartItems.get(item.productId) || 0) + item.quantity
      );
    }

    const productIds = new Set(cartItems.keys());
    const listings = await filterRecords(
      'produceListings',
      (item) => productIds.has(item.id),
      { session }
    );
    const listingById = new Map(listings.map((listing) => [listing.id, listing]));
    const checkoutItems = [];
    for (const [productId, quantity] of cartItems) {
      const listing = listingById.get(productId);
      if (!listing || listing.status !== 'available') {
        throw new AppError(409, 'A product in your cart is no longer available.');
      }
      if (quantity > listing.quantity) {
        throw new AppError(
          409,
          `${listing.produceName} has only ${listing.quantity} ${listing.unit} available.`
        );
      }
      checkoutItems.push({ listing, quantity });
    }

    const createdOrders = [];
    for (const { listing, quantity } of checkoutItems) {
      const reservedListing = await reserveProduceInventory(listing.id, quantity, { session });
      if (!reservedListing) {
        throw new AppError(409, `${listing.produceName} no longer has enough stock.`);
      }
      const now = new Date().toISOString();
      const order = {
        id: randomUUID(),
        orderNumber: `FL-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
        bidId: '',
        produceId: listing.id,
        produceName: listing.produceName,
        unit: listing.unit,
        imageUrl: listing.imageUrl || '',
        farmerId: listing.farmerId,
        buyerId: req.user.id,
        quantity,
        unitPrice: listing.expectedPrice,
        totalPrice: listing.expectedPrice * quantity,
        status: 'Pending',
        createdAt: now,
        updatedAt: now
      };
      const createdOrder = await insertRecord('orders', order, { session });
      createdOrders.push(createdOrder);
      await createNotification({
        recipientId: listing.farmerId,
        recipientRole: 'farmer',
        type: 'order_created',
        message: `New order ${order.orderNumber} for ${listing.produceName}.`,
        relatedId: order.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          produceId: listing.id,
          status: order.status
        },
        createdAt: now
      }, { session });
      await createNotification({
        recipientId: req.user.id,
        recipientRole: req.user.role,
        type: 'order_created',
        message: `Your order ${order.orderNumber} for ${listing.produceName} was placed.`,
        relatedId: order.id,
        metadata: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          produceId: listing.id,
          status: order.status
        },
        createdAt: now
      }, { session });
    }

    await updateRecord('carts', cart.id, {
      items: [],
      updatedAt: new Date().toISOString()
    }, { session });
    return createdOrders;
  });

  return res.status(201).json({ orders });
};
