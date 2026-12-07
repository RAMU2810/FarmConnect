import { Router } from 'express';
import { body, param, query } from 'express-validator';
import {
  applyToJob,
  createJob,
  deleteJob,
  getJob,
  listJobApplications,
  listJobs,
  listMyApplications,
  updateApplicationStatus,
  updateJob,
} from '../controllers/jobController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.get('/', [
  query('category').optional().trim().isLength({ max: 80 }),
  query('farmer').optional().isMongoId(),
  query('search').optional().trim().isLength({ min: 1, max: 80 }),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate,
], listJobs);

router.get('/mine/applications', authenticate, listMyApplications);

router.post('/', authenticate, authorize('farmer'), [
  body('title').trim().notEmpty().isLength({ max: 120 }),
  body('category').trim().notEmpty().isLength({ max: 80 }),
  body('description').trim().notEmpty().isLength({ max: 2000 }),
  body('requirements').optional().isArray({ max: 20 }),
  body('location.city').trim().notEmpty(),
  body('location.state').trim().notEmpty(),
  body('budget').optional().isFloat({ min: 0 }),
  body('jobType').optional().isIn(['daily', 'weekly', 'project']),
  body('startDate').isISO8601(),
  body('endDate').optional().isISO8601(),
  validate,
], createJob);

router.get('/:id', [param('id').isMongoId(), validate], getJob);
router.get('/:id/applications', authenticate, [param('id').isMongoId(), validate], listJobApplications);

router.post('/:id/apply', authenticate, authorize('worker'), [
  param('id').isMongoId(),
  body('message').optional().trim().isLength({ max: 600 }),
  body('expectedRate').optional().isFloat({ min: 0 }),
  validate,
], applyToJob);

router.patch('/:id', authenticate, [
  param('id').isMongoId(),
  body('title').optional().trim().isLength({ max: 120 }),
  body('category').optional().trim().isLength({ max: 80 }),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('status').optional().isIn(['open', 'assigned', 'completed', 'cancelled']),
  validate,
], updateJob);

router.delete('/:id', authenticate, [param('id').isMongoId(), validate], deleteJob);
router.patch('/applications/:id/status', authenticate, [
  param('id').isMongoId(),
  body('status').isIn(['shortlisted', 'accepted', 'rejected', 'completed']),
  validate,
], updateApplicationStatus);

export default router;
