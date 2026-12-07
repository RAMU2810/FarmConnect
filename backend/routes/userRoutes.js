import { Router } from 'express';
import { body, param } from 'express-validator';
import { getUser, updateProfile } from '../controllers/userController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);
router.get('/me', (req, res) => res.json({ success: true, data: { user: req.user } }));
router.patch('/me', [
  body('name').optional().trim().notEmpty().isLength({ max: 80 }),
  body('phone').optional().trim().isLength({ max: 25 }),
  body('address').optional().trim().isLength({ max: 250 }),
  body('location').optional().isObject(),
  validate,
], updateProfile);
router.get('/:id', [param('id').isMongoId(), validate], getUser);
export default router;
