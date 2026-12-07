import { Router } from 'express';
import {
  acceptBooking,
  cancelBooking,
  completeBooking,
  createBooking,
  getBooking,
  getMyBookings,
  listBookings,
  rejectBooking
} from '../controllers/bookingController.js';
import {
  authenticateToken,
  authorizeRole,
  requireWorkerProfile
} from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticateToken);

router.post('/', authorizeRole('farmer', 'buyer'), asyncHandler(createBooking));
router.get('/', authorizeRole('farmer', 'buyer', 'worker', 'equipment_owner', 'admin'), requireWorkerProfile, asyncHandler(listBookings));
router.get('/my-bookings', authorizeRole('farmer', 'buyer', 'worker', 'equipment_owner'), requireWorkerProfile, asyncHandler(getMyBookings));
router.get('/:id', authorizeRole('farmer', 'buyer', 'worker', 'equipment_owner', 'admin'), requireWorkerProfile, asyncHandler(getBooking));
router.put('/:id/accept', authorizeRole('worker', 'farmer', 'equipment_owner', 'admin'), requireWorkerProfile, asyncHandler(acceptBooking));
router.put('/:id/reject', authorizeRole('worker', 'farmer', 'equipment_owner', 'admin'), requireWorkerProfile, asyncHandler(rejectBooking));
router.put('/:id/cancel', authorizeRole('farmer', 'buyer', 'admin'), asyncHandler(cancelBooking));
router.put('/:id/complete', authorizeRole('worker', 'farmer', 'equipment_owner', 'admin'), requireWorkerProfile, asyncHandler(completeBooking));

export default router;
