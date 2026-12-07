import { Router } from 'express';
import { body, query } from 'express-validator';
import { createPriceRecord, listPriceHistory } from '../controllers/priceHistoryController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.get('/', [
  query('from').optional().isISO8601(),
  query('to').optional().isISO8601(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
], listPriceHistory);
router.post('/', authenticate, authorize('admin'), [
  body('produceName').trim().notEmpty().isLength({ max: 100 }),
  body('category').trim().notEmpty().isLength({ max: 80 }),
  body('price').isFloat({ min: 0 }),
  body('unit').isIn(['kg', 'quintal', 'ton', 'piece', 'crate']),
  body('recordedAt').optional().isISO8601(),
  validate,
], createPriceRecord);
export default router;
