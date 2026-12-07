import { Router } from 'express';
import {
  getProfile,
  getRoles,
  login,
  register,
  addRole,
  requestPasswordReset,
  resetPassword,
  resendRegistrationOtp,
  switchActiveRole,
  updateProfile,
  verifyRegistration
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.post('/register', asyncHandler(register));
router.post('/register/verify', asyncHandler(verifyRegistration));
router.post('/register/resend-otp', asyncHandler(resendRegistrationOtp));
router.post('/login', asyncHandler(login));
router.post('/password/forgot', asyncHandler(requestPasswordReset));
router.post('/password/reset', asyncHandler(resetPassword));
router.get('/roles', authenticate, asyncHandler(getRoles));
router.post('/roles', authenticate, asyncHandler(addRole));
router.patch('/active-role', authenticate, asyncHandler(switchActiveRole));
router.get('/profile', authenticate, asyncHandler(getProfile));
router.put('/profile', authenticate, asyncHandler(updateProfile));

export default router;
