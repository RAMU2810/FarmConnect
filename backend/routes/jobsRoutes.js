import { Router } from 'express';
import {
  applyForJob,
  createJob,
  deleteJob,
  getJob,
  listAvailableJobs,
  listJobApplications,
  listMyApplications,
  listMyJobs,
  updateApplicationStatus,
  updateJob,
  updateMyApplicationTask,
  withdrawMyApplication
} from '../controllers/jobsController.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticateToken);

router.get('/available', authorizeRole('worker'), asyncHandler(listAvailableJobs));
router.get('/mine', authorizeRole('farmer'), asyncHandler(listMyJobs));
router.get('/my-applications', authorizeRole('worker'), asyncHandler(listMyApplications));
router.post('/', authorizeRole('farmer'), asyncHandler(createJob));
router.get('/:id/applications', authorizeRole('farmer'), asyncHandler(listJobApplications));
router.post('/:id/applications', authorizeRole('worker'), asyncHandler(applyForJob));
router.patch(
  '/:id/applications/:applicationId/status',
  authorizeRole('farmer'),
  asyncHandler(updateApplicationStatus)
);
router.patch(
  '/:id/applications/:applicationId/task',
  authorizeRole('worker'),
  asyncHandler(updateMyApplicationTask)
);
router.delete(
  '/:id/applications/:applicationId',
  authorizeRole('worker'),
  asyncHandler(withdrawMyApplication)
);
router.patch('/:id', authorizeRole('farmer'), asyncHandler(updateJob));
router.delete('/:id', authorizeRole('farmer'), asyncHandler(deleteJob));
router.get('/:id', authorizeRole('farmer', 'worker'), asyncHandler(getJob));

export default router;
