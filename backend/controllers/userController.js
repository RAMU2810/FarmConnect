import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

export const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ['name', 'phone', 'address', 'location'];
  const updates = Object.fromEntries(
    Object.entries(req.body).filter(([key]) => allowed.includes(key)),
  );
  const user = await User.findByIdAndUpdate(req.user.id, updates, {
    new: true,
    runValidators: true,
  });
  res.json({ success: true, data: { user } });
});

export const getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('name role location createdAt');
  if (!user || (user.role === 'admin' && req.user.role !== 'admin')) {
    throw new HttpError(404, 'User not found');
  }
  res.json({ success: true, data: { user } });
});
