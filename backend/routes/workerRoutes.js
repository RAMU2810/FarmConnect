import { Router } from 'express';
import {
  createWorkerProfile,
  deleteWorkerProfile,
  getMyProfile,
  getWorker,
  getWorkerJobs,
  listWorkerJobRequests,
  listWorkers,
  updateWorkerProfile
} from '../controllers/workerController.js';
import { acceptBooking, rejectBooking } from '../controllers/bookingController.js';
import {
  authenticateToken,
  authorizeRole,
  requireWorkerProfile
} from '../middleware/auth.js';
import { imageUpload } from '../middleware/imageUpload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticateToken);

router.get('/my-profile', authorizeRole('worker'), asyncHandler(getMyProfile));
router.get('/my-jobs', authorizeRole('worker'), requireWorkerProfile, asyncHandler(getWorkerJobs));
router.get('/jobs', authorizeRole('worker'), requireWorkerProfile, asyncHandler(listWorkerJobRequests));
router.put('/jobs/:id/accept', authorizeRole('worker'), requireWorkerProfile, asyncHandler(acceptBooking));
router.put('/jobs/:id/reject', authorizeRole('worker'), requireWorkerProfile, asyncHandler(rejectBooking));

router.post('/', authorizeRole('worker'), imageUpload, asyncHandler(createWorkerProfile));
router.get('/', authorizeRole('farmer', 'worker', 'admin'), asyncHandler(listWorkers));
router.get('/:id', authorizeRole('farmer', 'worker', 'admin'), asyncHandler(getWorker));
router.put('/:id', authorizeRole('worker'), requireWorkerProfile, imageUpload, asyncHandler(updateWorkerProfile));
router.delete('/:id', authorizeRole('worker'), requireWorkerProfile, asyncHandler(deleteWorkerProfile));

export default router;
