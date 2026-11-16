import { Router } from 'express';
import {
  deleteMyOrder,
  getOrder,
  listFarmerOrders,
  listMyOrders,
  updateOrderStatus
} from '../controllers/orderController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);
router.get('/mine', asyncHandler(listMyOrders));
router.get('/farmer', authorize('farmer'), asyncHandler(listFarmerOrders));
router.delete('/:id', asyncHandler(deleteMyOrder));
router.get('/:id', asyncHandler(getOrder));
router.patch('/:id/status', asyncHandler(updateOrderStatus));

export default router;
