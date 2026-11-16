import { Router } from 'express';
import {
  getFarmerDashboard,
  getPriceAnalytics
} from '../controllers/analyticsController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.get('/farmer-dashboard', authenticate, authorize('farmer'), asyncHandler(getFarmerDashboard));
router.get('/prices', asyncHandler(getPriceAnalytics));

export default router;
