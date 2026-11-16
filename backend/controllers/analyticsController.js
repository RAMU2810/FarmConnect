import { filterRecords, findRecord } from '../data/repository.js';

const dayMilliseconds = 24 * 60 * 60 * 1000;

const getCurrentWeekDates = () => {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const mondayOffset = (new Date(today).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    new Date(today - mondayOffset * dayMilliseconds + index * dayMilliseconds)
      .toISOString()
      .slice(0, 10)
  );
};

export const getFarmerDashboard = async (req, res) => {
  const [products, orders] = await Promise.all([
    filterRecords('produceListings', (product) => product.farmerId === req.user.id),
    filterRecords('orders', (order) => order.farmerId === req.user.id)
  ]);
  const validOrders = orders.filter((order) => order.status !== 'Cancelled');
  const buyerIds = new Set(orders.map((order) => order.buyerId));
  const buyers = await filterRecords('users', (user) => buyerIds.has(user.id));
  const buyerById = new Map(buyers.map((buyer) => [buyer.id, buyer]));
  const productById = new Map(products.map((product) => [product.id, product]));
  const productCounts = new Map();

  for (const product of products) {
    const name = product.produceName || 'Unnamed product';
    const key = name.toLocaleLowerCase();
    const summary = productCounts.get(key) || { name, listings: 0 };
    summary.listings += 1;
    productCounts.set(key, summary);
  }

  const productSummary = [...productCounts.values()].sort((first, second) =>
    second.listings - first.listings || first.name.localeCompare(second.name)
  );
  const weekDates = getCurrentWeekDates();
  const salesByDate = new Map(weekDates.map((date) => [date, 0]));
  for (const order of validOrders) {
    const date = order.createdAt?.slice(0, 10);
    if (salesByDate.has(date)) {
      salesByDate.set(date, salesByDate.get(date) + order.totalPrice);
    }
  }
  const weeklySales = weekDates.map((date) => ({
    date,
    day: new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-IN', {
      weekday: 'short',
      timeZone: 'UTC'
    }),
    amount: salesByDate.get(date)
  }));
  const recentOrders = [...orders]
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .slice(0, 5)
    .map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      productName: order.produceName || productById.get(order.produceId)?.produceName || 'Product unavailable',
      customerName: buyerById.get(order.buyerId)?.name || 'Customer unavailable',
      createdAt: order.createdAt,
      totalPrice: order.totalPrice,
      status: order.status
    }));

  return res.json({
    dashboard: {
      totalProducts: products.length,
      totalOrders: orders.length,
      totalEarnings: validOrders.reduce((total, order) => total + order.totalPrice, 0),
      totalCustomers: buyerIds.size,
      weeklySales,
      weekTotal: weeklySales.reduce((total, day) => total + day.amount, 0),
      productSummary,
      recentOrders
    }
  });
};

export const getPriceAnalytics = async (req, res) => {
  const acceptedBids = await filterRecords('bids', (bid) => bid.status === 'accepted');
  const accepted = (await Promise.all(acceptedBids.map(async (bid) => {
    const produce = await findRecord('produceListings', (item) => item.id === bid.produceId);
    return produce ? { bid, produce } : null;
  }))).filter(Boolean).filter(({ produce }) => {
    const name = String(req.query.produceName || '').toLowerCase();
    const category = String(req.query.category || '').toLowerCase();
    const location = String(req.query.location || '').toLowerCase();
    return produce.produceName.toLowerCase().includes(name) &&
      produce.category.toLowerCase().includes(category) &&
      produce.location.toLowerCase().includes(location);
  });

  const groups = new Map();
  for (const { bid, produce } of accepted) {
    const key = `${produce.produceName}|${produce.category}|${produce.location}`;
    const group = groups.get(key) || {
      produceName: produce.produceName,
      category: produce.category,
      location: produce.location,
      acceptedBidCount: 0,
      total: 0,
      lowestPrice: Infinity,
      highestPrice: -Infinity
    };
    group.acceptedBidCount += 1;
    group.total += bid.bidAmount;
    group.lowestPrice = Math.min(group.lowestPrice, bid.bidAmount);
    group.highestPrice = Math.max(group.highestPrice, bid.bidAmount);
    groups.set(key, group);
  }
  const prices = [...groups.values()].map(({ total, ...group }) => ({
    ...group,
    averagePrice: Number((total / group.acceptedBidCount).toFixed(2))
  }));
  return res.json({
    basis: 'Accepted bids; prices are per produce unit.',
    sampleCount: accepted.length,
    prices
  });
};
