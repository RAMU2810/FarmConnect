import { randomUUID } from 'node:crypto';
import {
  filterRecords,
  findRecord,
  insertRecord,
  listRecords,
  updateRecord,
  withTransaction
} from '../data/repository.js';
import { createNotification } from '../services/notificationService.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';
import {
  requirePositiveNumber,
  requireString
} from '../utils/validation.js';
import {
  getBookingDates,
  getEquipmentAvailableDates,
  getEquipmentReservationSlots,
  getEquipmentReservedSlotsForBooking
} from '../utils/bookingDates.js';

const serviceTypes = ['WORKER', 'EQUIPMENT'];

const getUserRole = async (userId, fallback) =>
  (await findRecord('users', (user) => user.id === userId))?.role || fallback;

const getProviderDetails = async (serviceType, serviceId) => {
  if (serviceType === 'WORKER') {
    const worker = await findRecord('workers', (entry) =>
      entry.id === serviceId || entry.userId === serviceId
    );
    if (!worker) throw notFound('Worker profile not found.');
    return {
      providerId: worker.userId,
      providerRole: 'worker',
      serviceName: worker.fullName,
      serviceCategory: 'Agricultural worker',
      serviceId: worker.id,
      rateType: worker.wageType,
      rate: worker.wageAmount,
      isAvailable: worker.isAvailable !== false,
      availableDates: worker.availableDates
    };
  }
  const item = await findRecord('equipment', (entry) => entry.id === serviceId);
  if (!item) throw notFound('Equipment listing not found.');
  const provider = await findRecord('users', (user) => user.id === item.ownerId);
  return {
    providerId: item.ownerId,
    providerRole: provider?.role || 'equipment_owner',
    serviceName: item.equipmentName,
    serviceCategory: item.category,
    serviceId: item.id,
    rateType: item.rentalRateType,
    rate: item.rentalPrice,
    availableDates: getEquipmentAvailableDates(
      item.availableDates,
      item.availableStartDate,
      item.availableEndDate
    ),
    availableStartTime: item.availableStartTime || '00:00',
    availableEndTime: item.availableEndTime || '24:00'
  };
};

const hasBookingConflict = async (
  providerId,
  serviceType,
  serviceId,
  requestedDates,
  statuses = ['Accepted'],
  excludeBookingId = '',
  requestedSlots = []
) => {
  const requestedSlotSet = new Set(requestedSlots);
  return Boolean(await findRecord('bookings', (booking) =>
    booking.id !== excludeBookingId &&
    booking.providerId === providerId &&
    booking.serviceType === serviceType &&
    booking.serviceId === serviceId &&
    statuses.includes(booking.status) &&
    (serviceType === 'EQUIPMENT'
      ? getEquipmentReservedSlotsForBooking(booking)
        .some((slot) => requestedSlotSet.has(slot))
      : booking.bookingDate <= requestedDates.at(-1) &&
        (booking.bookingEndDate || booking.bookingDate) >= requestedDates[0])
  ));
};

const getOwnBookings = async (user) => {
  if (user.role === 'admin') return listRecords('bookings');
  return filterRecords('bookings', (booking) =>
    booking.farmerId === user.id || booking.providerId === user.id
  );
};

const canManageBooking = (booking, user) =>
  booking.serviceType === 'WORKER'
    ? booking.providerId === user.id && user.role === 'worker'
    : booking.providerId === user.id && ['equipment_owner', 'farmer'].includes(user.role);

const findBooking = async (id) => {
  const booking = await findRecord('bookings', (entry) => entry.id === id);
  if (!booking) throw notFound('Booking not found.');
  return booking;
};

const serializeBookingForUser = async (booking, userId) => {
  const result = { ...booking };
  const participants = await Promise.all([
    findRecord('users', (user) => user.id === booking.farmerId),
    findRecord('users', (user) => user.id === booking.providerId)
  ]);
  result.requesterName = participants[0]?.name || 'FarmConnect user';
  result.providerName = participants[1]?.name || 'FarmConnect provider';
  if (
    ['Accepted', 'Completed'].includes(booking.status) &&
    (userId === booking.farmerId || userId === booking.providerId)
  ) {
    result.requesterContactInformation = participants[0]?.mobileNumber || '';
    result.providerContactInformation = participants[1]?.mobileNumber || '';
  }
  return result;
};

const serializeBookingsForUser = (bookings, userId) =>
  Promise.all(bookings.map((booking) => serializeBookingForUser(booking, userId)));

export const createBooking = async (req, res) => {
  const body = req.body || {};
  if (!serviceTypes.includes(body.serviceType)) {
    throw badRequest('serviceType must be WORKER or EQUIPMENT.');
  }
  const serviceId = requireString(body.serviceId, 'serviceId', { max: 100 });
  const rateTypeDetails = await getProviderDetails(body.serviceType, serviceId);
  if (body.serviceType === 'EQUIPMENT' && rateTypeDetails.providerId === req.user.id) {
    throw badRequest('You cannot request a rental for your own equipment listing.');
  }
  if (body.serviceType === 'WORKER' && req.user.role !== 'farmer') {
    throw forbidden('Only farmers can book workers.');
  }
  if (body.serviceType === 'WORKER' && !rateTypeDetails.isAvailable) {
    throw new AppError(409, 'This worker is currently unavailable.');
  }
  const duration = requirePositiveNumber(body.duration, 'duration');
  if (!Number.isInteger(duration)) {
    throw badRequest('duration must be a whole number.');
  }
  const requestedDates = getBookingDates(body.bookingDate, duration, rateTypeDetails.rateType);
  const startHour = body.startHour === undefined ? undefined : Number(body.startHour);
  let requestedSlots = [];
  if (body.serviceType === 'EQUIPMENT') {
    if (rateTypeDetails.rateType === 'hourly') {
      if (!Number.isInteger(startHour)) {
        throw badRequest('startHour must be a whole hour from 0 to 23.');
      }
    } else if (body.startHour !== undefined) {
      throw badRequest('startHour is only valid for hourly equipment rentals.');
    }
    requestedSlots = getEquipmentReservationSlots({
      bookingDate: body.bookingDate,
      duration,
      rateType: rateTypeDetails.rateType,
      startHour,
      availableStartTime: rateTypeDetails.availableStartTime,
      availableEndTime: rateTypeDetails.availableEndTime
    });
  }
  let acreage = null;
  if (body.serviceType === 'EQUIPMENT' && rateTypeDetails.rateType === 'perAcre') {
    acreage = requirePositiveNumber(body.acreage, 'acreage');
  } else if (body.acreage !== undefined) {
    throw badRequest('acreage is only valid for per-acre equipment rentals.');
  }
  if (requestedDates.some((date) => !rateTypeDetails.availableDates.includes(date))) {
    throw new AppError(409, 'The provider is not available for every requested date.');
  }
  const conflictingStatuses = ['Pending', 'Accepted'];
  if (await hasBookingConflict(
    rateTypeDetails.providerId,
    body.serviceType,
    rateTypeDetails.serviceId,
    requestedDates,
    conflictingStatuses,
    '',
    requestedSlots
  )) {
    throw new AppError(
      409,
      body.serviceType === 'WORKER'
        ? 'This worker already has a pending or confirmed booking on an overlapping date.'
        : 'The selected equipment time slot is already reserved.'
    );
  }
  if (body.serviceType === 'WORKER' && await findRecord('bookings', (booking) =>
    booking.farmerId === req.user.id &&
    booking.serviceType === body.serviceType &&
    booking.serviceId === rateTypeDetails.serviceId &&
    booking.status === 'Pending' &&
    booking.bookingDate === requestedDates[0] &&
    booking.duration === duration
  )) {
    throw new AppError(409, 'You already have a pending booking for this provider and date.');
  }

  const location = requireString(body.location, 'location', { max: 200 });
  const workType = body.serviceType === 'WORKER'
    ? body.workType === undefined
      ? 'General farm work'
      : requireString(body.workType, 'workType', { max: 100 })
    : '';
  const description = body.serviceType === 'WORKER' && body.description !== undefined
    ? requireString(body.description, 'description', { max: 2000, min: 0 })
    : '';
  const totalPrice = rateTypeDetails.rate * (acreage ?? duration);
  if (!Number.isFinite(totalPrice) || totalPrice <= 0 || totalPrice > Number.MAX_SAFE_INTEGER) {
    throw badRequest('The calculated booking price is outside the supported range.');
  }

  const booking = {
    id: randomUUID(),
    farmerId: req.user.id,
    requesterRole: req.user.role,
    providerId: rateTypeDetails.providerId,
    providerRole: rateTypeDetails.providerRole,
    serviceType: body.serviceType,
    serviceId: rateTypeDetails.serviceId,
    serviceName: rateTypeDetails.serviceName,
    serviceCategory: rateTypeDetails.serviceCategory || '',
    workType,
    description,
    bookingDate: requestedDates[0],
    bookingEndDate: requestedDates.at(-1),
    duration,
    rateType: rateTypeDetails.rateType,
    unitPrice: rateTypeDetails.rate,
    location,
    totalPrice,
    acreage,
    status: 'Pending',
    startHour: body.serviceType === 'EQUIPMENT' && rateTypeDetails.rateType === 'hourly'
      ? startHour
      : null,
    reservedSlots: requestedSlots,
    activeReservation: body.serviceType === 'EQUIPMENT',
    createdAt: new Date().toISOString()
  };
  try {
    await withTransaction(async (session) => {
      await insertRecord('bookings', booking, { session });
      await createNotification({
        recipientId: rateTypeDetails.providerId,
        recipientRole: rateTypeDetails.providerRole,
        type: 'booking_requested',
        message: `${req.user.name || 'A user'} requested ${body.serviceType.toLowerCase()} booking for ${rateTypeDetails.serviceName} on ${booking.bookingDate}.`,
        relatedId: booking.id,
        metadata: {
          bookingId: booking.id,
          serviceType: booking.serviceType,
          serviceId: booking.serviceId,
          serviceName: rateTypeDetails.serviceName
        },
        createdAt: booking.createdAt
      }, { session });
    });
  } catch (error) {
    if (
      body.serviceType === 'EQUIPMENT' &&
      error.code === 11000 &&
      error.keyPattern?.reservedSlots
    ) {
      throw new AppError(409, 'The selected equipment time slot was just reserved. Please choose another time.');
    }
    throw error;
  }
  return res.status(201).json({
    success: true,
    message: 'Booking request created successfully.',
    data: { booking }
  });
};

export const listBookings = async (req, res) => {
  let items = await getOwnBookings(req.user);
  if (req.query.status) {
    items = items.filter((booking) => booking.status === req.query.status);
  }
  if (req.query.serviceType) {
    items = items.filter((booking) => booking.serviceType === req.query.serviceType);
  }
  items.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  return res.json({
    success: true,
    message: 'Bookings retrieved successfully.',
    data: {
      count: items.length,
      bookings: await serializeBookingsForUser(items, req.user.id)
    }
  });
};

export const getMyBookings = async (req, res) => {
  const items = (await getOwnBookings(req.user))
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  return res.json({
    success: true,
    message: 'Your booking history retrieved successfully.',
    data: {
      count: items.length,
      bookings: await serializeBookingsForUser(items, req.user.id)
    }
  });
};

export const getBooking = async (req, res) => {
  const booking = await findBooking(req.params.id);
  if (
    req.user.role !== 'admin' &&
    booking.farmerId !== req.user.id &&
    booking.providerId !== req.user.id
  ) {
    throw forbidden();
  }
  return res.json({
    success: true,
    message: 'Booking retrieved successfully.',
    data: { booking: await serializeBookingForUser(booking, req.user.id) }
  });
};

const updateBookingStatus = async (req, res, nextStatus) => {
  const booking = await findBooking(req.params.id);
  const isRenter = booking.farmerId === req.user.id &&
    ['farmer', 'buyer'].includes(req.user.role);
  const isProvider = canManageBooking(booking, req.user);
  if (!isRenter && !isProvider && req.user.role !== 'admin') throw forbidden();

  if (booking.status !== 'Pending' && booking.status !== 'Accepted') {
    throw new AppError(409, `A ${booking.status.toLowerCase()} booking cannot be changed.`);
  }

  if (nextStatus === 'Cancelled') {
    if (!isRenter && req.user.role !== 'admin') {
      throw forbidden('Only the user who requested the booking or an admin can cancel it.');
    }
  } else if (nextStatus === 'Completed') {
    if (!isProvider && req.user.role !== 'admin') {
      throw forbidden('Only the service provider or an admin can complete the booking.');
    }
    if (booking.status !== 'Accepted') {
      throw new AppError(409, 'Only accepted bookings can be completed.');
    }
  } else if (nextStatus === 'Accepted' || nextStatus === 'Rejected') {
    if (!isProvider && req.user.role !== 'admin') {
      throw forbidden('Only the assigned service provider or an admin can decide this booking.');
    }
    if (booking.status !== 'Pending') {
      throw new AppError(409, 'Only pending bookings can be accepted or rejected.');
    }
    if (nextStatus === 'Accepted') {
      const details = await getProviderDetails(booking.serviceType, booking.serviceId);
      const requestedDates = getBookingDates(
        booking.bookingDate,
        booking.duration,
        booking.rateType || details.rateType
      );
      if (requestedDates.some((date) => !details.availableDates.includes(date))) {
        throw new AppError(409, 'The provider is no longer available for every requested date.');
      }
      const conflictingStatuses = ['Pending', 'Accepted'];
      const requestedSlots = booking.serviceType === 'EQUIPMENT'
        ? getEquipmentReservedSlotsForBooking(booking)
        : [];
      if (await hasBookingConflict(
        booking.providerId,
        booking.serviceType,
        booking.serviceId,
        requestedDates,
        conflictingStatuses,
        booking.id,
        requestedSlots
      )) {
        throw new AppError(409, 'Another booking overlaps the requested time slot.');
      }
    }
  }

  const updates = {
    status: nextStatus,
    activeReservation: booking.serviceType === 'EQUIPMENT' && nextStatus === 'Accepted',
    updatedAt: new Date().toISOString()
  };
  if (booking.serviceType === 'EQUIPMENT' && nextStatus === 'Accepted') {
    updates.reservedSlots = getEquipmentReservedSlotsForBooking(booking);
  }
  const updated = await withTransaction(async (session) => {
    const updatedBooking = await updateRecord('bookings', booking.id, updates, { session });
    if (!updatedBooking) throw notFound('Booking not found.');

    const recipientIds = nextStatus === 'Cancelled'
      ? req.user.role === 'admin'
        ? [booking.farmerId, booking.providerId]
        : [booking.providerId]
      : [booking.farmerId];
    const serviceName = booking.serviceType === 'WORKER'
      ? 'worker booking'
      : 'equipment booking';
    const messages = {
      Accepted: `Your ${serviceName} for ${booking.bookingDate} has been confirmed.`,
      Rejected: `Your ${serviceName} request for ${booking.bookingDate} was rejected.`,
      Cancelled: `The ${serviceName} for ${booking.bookingDate} was cancelled.`,
      Completed: `Your ${serviceName} for ${booking.bookingDate} was completed.`
    };
    const notificationType = {
      Accepted: 'booking_accepted',
      Rejected: 'booking_rejected',
      Cancelled: 'booking_cancelled',
      Completed: 'booking_completed'
    }[nextStatus];

    for (const recipientId of new Set(recipientIds)) {
      if (recipientId === req.user.id) continue;
      const fallbackRole = recipientId === booking.providerId
        ? booking.providerRole || (booking.serviceType === 'WORKER' ? 'worker' : 'equipment_owner')
        : booking.requesterRole || 'farmer';
      const recipientRole = await getUserRole(recipientId, fallbackRole);
      if (!['farmer', 'buyer', 'equipment_owner', 'worker'].includes(recipientRole)) continue;
      await createNotification({
        recipientId,
        recipientRole,
        type: notificationType,
        message: messages[nextStatus],
        relatedId: booking.id,
        metadata: {
          bookingId: booking.id,
          serviceType: booking.serviceType,
          serviceId: booking.serviceId,
          status: nextStatus
        },
        createdAt: updates.updatedAt
      }, { session });
    }
    return updatedBooking;
  });
  return res.json({
    success: true,
    message: `Booking ${nextStatus.toLowerCase()} successfully.`,
    data: { booking: await serializeBookingForUser(updated, req.user.id) }
  });
};

export const acceptBooking = async (req, res) => updateBookingStatus(req, res, 'Accepted');
export const rejectBooking = async (req, res) => updateBookingStatus(req, res, 'Rejected');
export const cancelBooking = async (req, res) => updateBookingStatus(req, res, 'Cancelled');
export const completeBooking = async (req, res) => updateBookingStatus(req, res, 'Completed');
