import { Router } from 'express';
import {
  createEquipment,
  deleteEquipment,
  getEquipment,
  getEquipmentAvailability,
  getEquipmentStats,
  getMyBookings,
  getMyListings,
  listEquipmentDirectory,
  listEquipment,
  updateEquipment
} from '../controllers/equipmentController.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { imageUpload } from '../middleware/imageUpload.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticateToken);

router.get('/my-listings', authorizeRole('equipment_owner', 'farmer'), asyncHandler(getMyListings));
router.get('/my-bookings', authorizeRole('equipment_owner', 'farmer'), asyncHandler(getMyBookings));
router.get('/stats', authorizeRole('farmer', 'buyer', 'equipment_owner', 'admin'), asyncHandler(getEquipmentStats));
router.get('/directory', authorizeRole('farmer'), asyncHandler(listEquipmentDirectory));
router.get('/:id/availability', authorizeRole('farmer', 'buyer', 'equipment_owner', 'admin'), asyncHandler(getEquipmentAvailability));
router.post('/', authorizeRole('equipment_owner', 'farmer'), imageUpload, asyncHandler(createEquipment));
router.get('/', authorizeRole('farmer', 'buyer', 'equipment_owner', 'admin'), asyncHandler(listEquipment));
router.get('/:id', authorizeRole('farmer', 'buyer', 'equipment_owner', 'admin'), asyncHandler(getEquipment));
router.put('/:id', authorizeRole('equipment_owner', 'farmer'), imageUpload, asyncHandler(updateEquipment));
router.delete('/:id', authorizeRole('equipment_owner', 'farmer'), asyncHandler(deleteEquipment));

export default router;
