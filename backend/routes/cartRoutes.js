import { Router } from 'express';
import {
  addCartItem,
  checkoutCart,
  getMyCart,
  removeCartItem,
  updateCartItem
} from '../controllers/cartController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate, authorize('buyer'));
router.get('/', asyncHandler(getMyCart));
router.post('/', asyncHandler(addCartItem));
router.post('/checkout', asyncHandler(checkoutCart));
router.patch('/:productId', asyncHandler(updateCartItem));
router.delete('/:productId', asyncHandler(removeCartItem));

export default router;
