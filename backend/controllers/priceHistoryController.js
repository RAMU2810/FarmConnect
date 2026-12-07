import PriceHistory from '../models/PriceHistory.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getPagination, paginated } from '../utils/apiFeatures.js';

export const listPriceHistory = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  if (req.query.produceName) filter.produceName = new RegExp(escapeRegex(req.query.produceName), 'i');
  if (req.query.state) filter['location.state'] = req.query.state;
  if (req.query.from || req.query.to) {
    filter.recordedAt = {};
    if (req.query.from) filter.recordedAt.$gte = new Date(req.query.from);
    if (req.query.to) filter.recordedAt.$lte = new Date(req.query.to);
  }
  const [items, total] = await Promise.all([
    PriceHistory.find(filter).sort({ recordedAt: -1 }).skip(skip).limit(limit),
    PriceHistory.countDocuments(filter),
  ]);
  res.json({ success: true, data: paginated(items, total, page, limit) });
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const createPriceRecord = asyncHandler(async (req, res) => {
  const record = await PriceHistory.create(req.body);
  res.status(201).json({ success: true, data: { record } });
});
