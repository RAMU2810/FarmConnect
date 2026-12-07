import mongoose from 'mongoose';
import { normalizePersonName } from '../../shared/nameUtils.js';

const { Schema } = mongoose;

const entityOptions = { versionKey: false, minimize: false };
const idField = { type: String, required: true, unique: true, index: true };

const userSchema = new Schema({
  id: idField,
  name: { type: String, required: true, set: normalizePersonName },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mobileNumber: { type: String, default: '' },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true },
  roles: { type: [String], default: [] },
  activeRole: { type: String, default: '' },
  location: { type: String, default: '' },
  skills: { type: [String], default: [] },
  farmName: { type: String, default: '' },
  farmSize: { type: String, default: '' },
  address: { type: String, default: '' },
  city: { type: String, default: '' },
  state: { type: String, default: '' },
  pincode: { type: String, default: '' },
  wishlistProductIds: { type: [String], default: [] },
  isVerified: { type: Boolean, default: false },
  isBlocked: { type: Boolean, default: false },
  createdAt: { type: String, required: true }
}, entityOptions);

const pendingRegistrationSchema = new Schema({
  id: idField,
  name: { type: String, required: true, set: normalizePersonName },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mobileNumber: { type: String, default: '' },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true },
  roles: { type: [String], default: [] },
  workerProfile: { type: Schema.Types.Mixed, default: null },
  location: { type: String, default: '' },
  createdAt: { type: String, required: true },
  lastOtpSentAt: { type: Number, default: null }
}, entityOptions);

const authChallengeSchema = new Schema({
  id: idField,
  email: { type: String, required: true },
  purpose: { type: String, enum: ['registration', 'password_reset'], required: true },
  salt: { type: String, required: true },
  otpHash: { type: String, required: true, select: false },
  attempts: { type: Number, default: 0 },
  createdAt: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
  lastSentAt: { type: Number, required: true }
}, entityOptions);
authChallengeSchema.index({ email: 1, purpose: 1 }, { unique: true });
authChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const otpCooldownSchema = new Schema({
  id: idField,
  email: { type: String, required: true },
  purpose: { type: String, enum: ['registration', 'password_reset'], required: true },
  lastSentAt: { type: Number, default: 0 },
  inFlight: { type: Boolean, default: false }
}, entityOptions);
otpCooldownSchema.index({ email: 1, purpose: 1 }, { unique: true });

const workerSchema = new Schema({
  id: idField,
  userId: { type: String, required: true, unique: true },
  fullName: { type: String, required: true, set: normalizePersonName },
  mobileNumber: { type: String, required: true },
  location: { type: String, required: true },
  skills: { type: [String], required: true },
  wageType: { type: String, enum: ['daily', 'hourly'], required: true },
  wageAmount: { type: Number, required: true },
  experienceYears: { type: Number, required: true },
  availableDates: { type: [String], required: true },
  isAvailable: { type: Boolean, default: true },
  imageUrl: { type: String, default: '' },
  imagePublicId: { type: String, default: '' },
  createdAt: { type: String, required: true },
  updatedAt: String
}, entityOptions);

const bookingSchema = new Schema({
  id: idField,
  farmerId: { type: String, required: true },
  requesterRole: { type: String, enum: ['farmer', 'buyer'], default: 'farmer' },
  providerId: { type: String, required: true },
  providerRole: { type: String, enum: ['farmer', 'equipment_owner', 'worker'] },
  serviceType: { type: String, enum: ['WORKER', 'EQUIPMENT'], required: true },
  serviceId: { type: String, required: true },
  serviceName: { type: String, default: '' },
  serviceCategory: { type: String, default: '' },
  workType: { type: String, default: '' },
  description: { type: String, default: '' },
  bookingDate: { type: String, required: true },
  bookingEndDate: { type: String, required: true },
  duration: { type: Number, required: true },
  startHour: { type: Number, default: null },
  reservedSlots: { type: [String], default: [] },
  activeReservation: { type: Boolean, default: false },
  rateType: { type: String, required: true },
  unitPrice: { type: Number, required: true },
  location: { type: String, required: true },
  totalPrice: { type: Number, required: true },
  acreage: { type: Number, default: null },
  status: { type: String, required: true, index: true },
  createdAt: { type: String, required: true },
  updatedAt: String
}, entityOptions);
bookingSchema.index(
  { serviceId: 1, reservedSlots: 1 },
  {
    unique: true,
    partialFilterExpression: { serviceType: 'EQUIPMENT', activeReservation: true },
    name: 'unique_active_equipment_reservations'
  }
);

const jobApplicationSchema = new Schema({
  id: { type: String, required: true },
  workerId: { type: String, required: true },
  workerName: { type: String, required: true },
  contactInformation: { type: String, required: true },
  skills: { type: [String], required: true },
  status: {
    type: String,
    enum: ['Pending', 'Accepted', 'Rejected', 'In Progress', 'Completed'],
    required: true
  },
  appliedAt: { type: String, required: true }
}, { _id: false });

const jobSchema = new Schema({
  id: idField,
  farmerId: { type: String, required: true, index: true },
  farmerName: { type: String, required: true },
  title: { type: String, required: true },
  category: {
    type: String,
    enum: [
      'Paddy Plantation',
      'Crop Harvesting',
      'Irrigation Work',
      'Weed Removal',
      'Fertilizer Application',
      'Tractor Driver',
      'Vegetable Picking',
      'Land Preparation'
    ],
    required: true
  },
  description: { type: String, required: true },
  location: { type: String, required: true },
  salaryPerDay: { type: Number, required: true },
  workersRequired: { type: Number, required: true },
  duration: { type: String, required: true },
  startDate: { type: String, required: true },
  skills: { type: [String], required: true },
  contactInformation: { type: String, required: true },
  status: {
    type: String,
    enum: ['Open', 'Filled', 'Closed', 'In Progress', 'Completed'],
    required: true,
    index: true
  },
  applications: { type: [jobApplicationSchema], default: [] },
  createdAt: { type: String, required: true },
  updatedAt: String
}, entityOptions);

const notificationSchema = new Schema({
  id: idField,
  recipientId: { type: String, required: true, index: true },
  recipientRole: {
    type: String,
    enum: ['farmer', 'buyer', 'equipment_owner', 'worker'],
    required: true
  },
  type: {
    type: String,
    enum: [
      'job_application',
      'application_withdrawn',
      'application_accepted',
      'application_rejected',
      'job_task_updated',
      'booking_requested',
      'booking_accepted',
      'booking_rejected',
      'booking_cancelled',
      'booking_completed',
      'order_created',
      'order_status_updated',
      'order_dispatched',
      'order_delivered',
      'order_cancelled',
      'bid_received',
      'bid_updated',
      'bid_withdrawn',
      'bid_accepted',
      'bid_rejected'
    ],
    required: true
  },
  message: { type: String, required: true },
  relatedId: { type: String, default: '' },
  metadata: { type: Schema.Types.Mixed, default: () => ({}) },
  isRead: { type: Boolean, default: false, index: true },
  readAt: { type: String, default: null },
  farmerId: { type: String, index: true },
  workerName: String,
  jobId: String,
  jobTitle: String,
  applicationId: String,
  applicationDate: String,
  createdAt: { type: String, required: true }
}, entityOptions);
notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ farmerId: 1, createdAt: -1 });

const equipmentSchema = new Schema({
  id: idField,
  ownerId: { type: String, required: true },
  equipmentName: { type: String, required: true },
  category: { type: String, required: true },
  description: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  imagePublicId: { type: String, default: '' },
  rentalRateType: { type: String, enum: ['perAcre', 'hourly', 'daily'], required: true },
  rentalPrice: { type: Number, required: true },
  location: { type: String, required: true },
  availableDates: { type: [String], required: true },
  availableStartDate: String,
  availableEndDate: String,
  availableStartTime: { type: String, default: '00:00' },
  availableEndTime: { type: String, default: '24:00' },
  createdAt: { type: String, required: true },
  updatedAt: String
}, entityOptions);

const produceSchema = new Schema({
  id: idField,
  farmerId: { type: String, required: true },
  produceName: { type: String, required: true },
  category: { type: String, required: true },
  quantity: { type: Number, required: true },
  unit: { type: String, required: true },
  expectedPrice: { type: Number, required: true },
  location: { type: String, default: '' },
  description: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  imagePublicId: { type: String, default: '' },
  status: { type: String, required: true, index: true },
  createdAt: { type: String, required: true },
  updatedAt: String
}, entityOptions);

const cartItemSchema = new Schema({
  productId: { type: String, required: true },
  quantity: { type: Number, required: true }
}, { _id: false });

const cartSchema = new Schema({
  id: idField,
  buyerId: { type: String, required: true, unique: true },
  items: { type: [cartItemSchema], default: [] },
  updatedAt: String
}, entityOptions);

const bidSchema = new Schema({
  id: idField,
  produceId: { type: String, required: true, index: true },
  buyerId: { type: String, required: true },
  bidAmount: { type: Number, required: true },
  quantity: { type: Number, required: true },
  message: { type: String, default: '' },
  status: { type: String, required: true, index: true },
  createdAt: { type: String, required: true },
  updatedAt: String
}, entityOptions);

const orderSchema = new Schema({
  id: idField,
  orderNumber: { type: String, required: true, unique: true },
  bidId: { type: String, default: '' },
  produceId: { type: String, required: true, index: true },
  produceName: { type: String, default: '' },
  unit: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  farmerId: { type: String, required: true },
  buyerId: { type: String, required: true },
  quantity: { type: Number, required: true },
  unitPrice: { type: Number, required: true },
  totalPrice: { type: Number, required: true },
  status: { type: String, required: true, index: true },
  deliveryOtpSalt: { type: String, default: '' },
  deliveryOtpHash: { type: String, default: '', select: false },
  deliveryOtpAttempts: { type: Number, default: 0 },
  deliveryOtpExpiresAt: { type: Date, default: null },
  deliveryOtpDispatching: { type: Boolean, default: false },
  deliveredAt: { type: Date, default: null },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true }
}, entityOptions);

const createModel = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);

export const models = {
  users: createModel('User', userSchema),
  pendingRegistrations: createModel('PendingRegistration', pendingRegistrationSchema),
  authChallenges: createModel('AuthChallenge', authChallengeSchema),
  otpCooldowns: createModel('OtpCooldown', otpCooldownSchema),
  workers: createModel('Worker', workerSchema),
  bookings: createModel('Booking', bookingSchema),
  jobs: createModel('Job', jobSchema),
  notifications: createModel('Notification', notificationSchema),
  equipment: createModel('Equipment', equipmentSchema),
  produceListings: createModel('ProduceListing', produceSchema),
  carts: createModel('Cart', cartSchema),
  bids: createModel('Bid', bidSchema),
  orders: createModel('Order', orderSchema)
};
