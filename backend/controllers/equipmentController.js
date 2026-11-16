import { randomUUID } from 'node:crypto';
import {
  filterRecords,
  findRecord,
  findRecordsByIds,
  insertRecord,
  listRecords,
  removeRecord,
  updateRecord
} from '../data/repository.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';
import {
  requireAvailableDates,
  requirePositiveNumber,
  requireString
} from '../utils/validation.js';
import {
  getEquipmentAvailableDates,
  getEquipmentHourRange,
  getEquipmentReservedSlotsForBooking
} from '../utils/bookingDates.js';
import {
  cleanupListingImage,
  rejectImageUrl,
  resolveListingImage
} from '../utils/listingImage.js';

const equipmentFields = [
  'equipmentName',
  'category',
  'description',
  'rentalRateType',
  'rentalPrice',
  'location',
  'availableDates',
  'availableStartDate',
  'availableEndDate',
  'availableStartTime',
  'availableEndTime',
  'removeImage'
];
const availabilityScheduleFields = [
  'availableStartDate',
  'availableEndDate',
  'availableStartTime',
  'availableEndTime'
];

const requireAvailabilityTime = (value, field, { allowEndOfDay = false } = {}) => {
  const validTime = typeof value === 'string' &&
    (/^(?:[01]\d|2[0-3]):00$/.test(value) || (allowEndOfDay && value === '24:00'));
  if (!validTime) {
    throw badRequest(`${field} must be an hourly time in HH:00 format.`);
  }
  return value;
};

const validateEquipment = (body, existing = {}, hasImageUpload = false) => {
  const values = {};
  if (!equipmentFields.some((field) => Object.hasOwn(body, field)) && !hasImageUpload && existing.id) {
    throw badRequest('Provide at least one equipment field to update.');
  }

  for (const field of ['equipmentName', 'category', 'location']) {
    if (Object.hasOwn(body, field)) {
      values[field] = requireString(body[field], field, { max: 200 });
    } else if (!existing[field]) {
      throw badRequest(`${field} is required.`);
    }
  }

  if (Object.hasOwn(body, 'description')) {
    values.description = requireString(body.description, 'description', { max: 2000, min: 0 });
  } else if (existing.description === undefined) {
    values.description = '';
  }
  if (Object.hasOwn(body, 'rentalRateType')) {
    if (!['perAcre', 'hourly', 'daily'].includes(body.rentalRateType)) {
      throw badRequest('rentalRateType must be perAcre, hourly, or daily.');
    }
    values.rentalRateType = body.rentalRateType;
  } else if (!existing.rentalRateType) {
    throw badRequest('rentalRateType is required.');
  }
  if (Object.hasOwn(body, 'rentalPrice')) {
    values.rentalPrice = requirePositiveNumber(body.rentalPrice, 'rentalPrice');
  } else if (!existing.rentalPrice) {
    throw badRequest('rentalPrice is required.');
  }
  const hasAvailabilitySchedule = availabilityScheduleFields.some((field) =>
    Object.hasOwn(body, field)
  );
  if (hasAvailabilitySchedule) {
    const startDateValue = body.availableStartDate ??
      existing.availableStartDate ??
      existing.availableDates?.[0];
    const endDateValue = body.availableEndDate ??
      existing.availableEndDate ??
      existing.availableDates?.at(-1) ??
      startDateValue;
    const startDate = requireAvailableDates([startDateValue])[0];
    const endDate = requireAvailableDates([endDateValue])[0];
    if (endDate < startDate) {
      throw badRequest('availableEndDate must be on or after availableStartDate.');
    }

    const availableStartTime = requireAvailabilityTime(
      body.availableStartTime ?? existing.availableStartTime ?? '00:00',
      'availableStartTime'
    );
    const availableEndTime = requireAvailabilityTime(
      body.availableEndTime ?? existing.availableEndTime ?? '24:00',
      'availableEndTime',
      { allowEndOfDay: true }
    );
    const { startHour, endHour } = getEquipmentHourRange(
      availableStartTime,
      availableEndTime
    );
    if (endHour <= startHour) {
      throw badRequest('availableEndTime must be after availableStartTime.');
    }

    values.availableStartDate = startDate;
    values.availableEndDate = endDate;
    values.availableStartTime = availableStartTime;
    values.availableEndTime = availableEndTime;
    values.availableDates = requireAvailableDates(
      getEquipmentAvailableDates([], startDate, endDate)
    );
  } else if (Object.hasOwn(body, 'availableDates')) {
    let availableDates = body.availableDates;
    if (typeof availableDates === 'string') {
      try {
        availableDates = JSON.parse(availableDates);
      } catch {
        throw badRequest('availableDates must be a JSON array.');
      }
    }
    values.availableDates = requireAvailableDates(availableDates);
    if (existing.availableStartDate || existing.availableEndDate) {
      values.availableStartDate = values.availableDates[0];
      values.availableEndDate = values.availableDates.at(-1);
    }
  } else if (!existing.availableDates?.length) {
    throw badRequest('availableDates is required.');
  }
  return { ...existing, ...values };
};

const findEquipment = (id) => findRecord('equipment', (item) => item.id === id);
const availableDatesFor = (item) => getEquipmentAvailableDates(
  item.availableDates,
  item.availableStartDate,
  item.availableEndDate
);
const availableOnOrAfterToday = (item) => {
  const today = new Date().toISOString().slice(0, 10);
  return availableDatesFor(item).some((date) => date >= today);
};
const activeEquipmentBookings = () => filterRecords('bookings', (booking) =>
  booking.serviceType === 'EQUIPMENT' &&
  ['Pending', 'Accepted'].includes(booking.status)
);
const availabilityStatusesFor = (listings, bookings) => {
  const reservedSlotsByEquipment = new Map();
  for (const booking of bookings) {
    if (!reservedSlotsByEquipment.has(booking.serviceId)) {
      reservedSlotsByEquipment.set(booking.serviceId, new Set());
    }
    for (const slot of getEquipmentReservedSlotsForBooking(booking)) {
      reservedSlotsByEquipment.get(booking.serviceId).add(slot);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const currentHour = new Date().getUTCHours();
  return new Map(listings.map((item) => {
    const reservedSlots = reservedSlotsByEquipment.get(item.id) || new Set();
    const isHourly = item.rentalRateType === 'hourly';
    const { startHour, endHour } = getEquipmentHourRange(
      item.availableStartTime || '00:00',
      item.availableEndTime || '24:00'
    );
    const hasAvailablePeriod = availableDatesFor(item)
      .filter((date) => date >= today)
      .some((date) => {
        const firstHour = isHourly && date === today
          ? Math.max(startHour, currentHour)
          : startHour;
        const availableHours = Array.from(
          { length: Math.max(0, endHour - firstHour) },
          (_, offset) => firstHour + offset
        );
        const freeSlots = availableHours.filter((hour) =>
          !reservedSlots.has(`${date}:${String(hour).padStart(2, '0')}`)
        );
        return isHourly
          ? freeSlots.length > 0
          : availableHours.length > 0 && freeSlots.length === availableHours.length;
      });
    return [item.id, hasAvailablePeriod ? 'Available' : 'Booked/Unavailable'];
  }));
};

const publicEquipment = (item) => {
  const availableDates = availableDatesFor(item);
  return {
    id: item.id,
    ownerId: item.ownerId,
    equipmentName: item.equipmentName,
    category: item.category,
    description: item.description,
    imageUrl: item.imageUrl,
    rentalRateType: item.rentalRateType,
    rentalPrice: item.rentalPrice,
    location: item.location,
    availableDates,
    availableStartDate: item.availableStartDate || availableDates[0] || '',
    availableEndDate: item.availableEndDate || availableDates.at(-1) || '',
    availableStartTime: item.availableStartTime || '00:00',
    availableEndTime: item.availableEndTime || '24:00',
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
};

export const createEquipment = async (req, res) => {
  rejectImageUrl(req.body || {});
  const values = validateEquipment(req.body || {});
  values.availableDates = getEquipmentAvailableDates(
    values.availableDates,
    values.availableStartDate,
    values.availableEndDate
  );
  const image = await resolveListingImage(req, null, 'farmlink/equipment');
  const item = {
    id: randomUUID(),
    ownerId: req.user.id,
    ...values,
    imageUrl: image.imageUrl,
    imagePublicId: image.imagePublicId,
    createdAt: new Date().toISOString()
  };
  let created;
  try {
    created = await insertRecord('equipment', item);
  } catch (error) {
    await cleanupListingImage(image.imagePublicId);
    throw error;
  }
  return res.status(201).json({
    success: true,
    message: 'Equipment listing created successfully.',
    data: { equipment: publicEquipment(created) }
  });
};

export const listEquipment = async (req, res) => {
  const search = String(req.query.search || '').toLowerCase();
  const category = String(req.query.category || '').toLowerCase();
  const location = String(req.query.location || '').toLowerCase();
  const rentalRateType = String(req.query.rentalRateType || '').toLowerCase();
  const listings = await filterRecords('equipment', (item) =>
    availableOnOrAfterToday(item) &&
    item.equipmentName.toLowerCase().includes(search) &&
    item.category.toLowerCase().includes(category) &&
    item.location.toLowerCase().includes(location) &&
    (!rentalRateType || item.rentalRateType === rentalRateType)
  );
  const availabilityStatuses = availabilityStatusesFor(
    listings,
    await activeEquipmentBookings()
  );
  return res.json({
    success: true,
    message: 'Available equipment retrieved successfully.',
    data: {
      count: listings.length,
      equipment: listings.map((item) => ({
        ...publicEquipment(item),
        availabilityStatus: availabilityStatuses.get(item.id),
        isOwner: item.ownerId === req.user.id
      }))
    }
  });
};

export const listEquipmentDirectory = async (req, res) => {
  const includeOwned = req.query.includeOwned === 'true';
  const listings = (await listRecords('equipment'))
    .filter((item) => includeOwned || item.ownerId !== req.user.id);
  const ownerIds = new Set(listings.map((item) => item.ownerId));
  const [owners, activeBookings] = await Promise.all([
    findRecordsByIds('users', ownerIds),
    activeEquipmentBookings()
  ]);
  const ownersById = new Map(owners.map((owner) => [owner.id, owner.name]));
  const availabilityStatuses = availabilityStatusesFor(listings, activeBookings);
  return res.json({
    success: true,
    message: 'Equipment directory retrieved successfully.',
    data: {
      count: listings.length,
      equipment: listings.map((item) => ({
        ...publicEquipment(item),
        ownerName: ownersById.get(item.ownerId) || 'Unknown owner',
        availabilityStatus: availabilityStatuses.get(item.id),
        isOwner: item.ownerId === req.user.id
      }))
    }
  });
};

export const getEquipmentStats = async (req, res) => {
  const [listings, activeBookings] = await Promise.all([
    listRecords('equipment'),
    activeEquipmentBookings()
  ]);
  const availabilityStatuses = availabilityStatusesFor(listings, activeBookings);
  const availableEquipment = listings.filter((item) =>
    availabilityStatuses.get(item.id) === 'Available'
  ).length;

  return res.json({
    success: true,
    message: 'Equipment statistics retrieved successfully.',
    data: {
      totalListings: listings.length,
      availableEquipment
    }
  });
};

export const getEquipment = async (req, res) => {
  const item = await findEquipment(req.params.id);
  if (!item) throw notFound('Equipment listing not found.');
  if (
    !availableOnOrAfterToday(item) &&
    item.ownerId !== req.user.id &&
    req.user.role !== 'admin'
  ) {
    throw notFound('Equipment listing not found.');
  }
  return res.json({
    success: true,
    message: 'Equipment listing retrieved successfully.',
    data: { equipment: publicEquipment(item) }
  });
};

export const getEquipmentAvailability = async (req, res) => {
  const item = await findEquipment(req.params.id);
  if (!item) throw notFound('Equipment listing not found.');

  const availableDates = availableDatesFor(item);
  const availableDateSet = new Set(availableDates);
  const activeBookings = await filterRecords('bookings', (booking) =>
    booking.serviceType === 'EQUIPMENT' &&
    booking.serviceId === item.id &&
    ['Pending', 'Accepted'].includes(booking.status)
  );
  const reservedSlots = [...new Set(activeBookings
    .flatMap(getEquipmentReservedSlotsForBooking)
    .filter((slot) => availableDateSet.has(slot.slice(0, 10))))]
    .sort();

  return res.json({
    success: true,
    message: 'Equipment availability retrieved successfully.',
    data: {
      availability: {
        availableDates,
        reservedSlots,
        availableStartTime: item.availableStartTime || '00:00',
        availableEndTime: item.availableEndTime || '24:00'
      }
    }
  });
};

export const getMyListings = async (req, res) => {
  const listings = await filterRecords('equipment', (item) => item.ownerId === req.user.id);
  const availabilityStatuses = availabilityStatusesFor(
    listings,
    await activeEquipmentBookings()
  );
  return res.json({
    success: true,
    message: 'Your equipment listings retrieved successfully.',
    data: {
      count: listings.length,
      equipment: listings.map((item) => ({
        ...publicEquipment(item),
        availabilityStatus: availabilityStatuses.get(item.id)
      }))
    }
  });
};

export const updateEquipment = async (req, res) => {
  rejectImageUrl(req.body || {});
  const item = await findEquipment(req.params.id);
  if (!item) throw notFound('Equipment listing not found.');
  if (item.ownerId !== req.user.id) throw forbidden();
  const values = validateEquipment(req.body || {}, item, Boolean(req.file));
  values.availableDates = getEquipmentAvailableDates(
    values.availableDates,
    values.availableStartDate,
    values.availableEndDate
  );
  const activeEquipmentBookings = await filterRecords('bookings', (booking) =>
    booking.serviceType === 'EQUIPMENT' &&
    booking.serviceId === item.id &&
    ['Pending', 'Accepted'].includes(booking.status)
  );
  const allowedDates = new Set(values.availableDates);
  const { startHour, endHour } = getEquipmentHourRange(
    values.availableStartTime || '00:00',
    values.availableEndTime || '24:00'
  );
  const scheduleChangesConflict = activeEquipmentBookings.some((booking) =>
    getEquipmentReservedSlotsForBooking(booking).some((slot) => {
      const date = slot.slice(0, 10);
      const hour = Number(slot.slice(11, 13));
      return !allowedDates.has(date) || hour < startHour || hour >= endHour;
    })
  );
  if (scheduleChangesConflict) {
    throw new AppError(
      409,
      'Availability cannot exclude a date or hour with a pending or accepted rental.'
    );
  }
  const image = await resolveListingImage(req, item, 'farmlink/equipment');
  let updated;
  try {
    updated = await updateRecord('equipment', item.id, {
      ...values,
      imageUrl: image.imageUrl,
      imagePublicId: image.imagePublicId,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    if (req.file) await cleanupListingImage(image.imagePublicId);
    throw error;
  }
  await cleanupListingImage(image.previousImagePublicId);
  const availabilityStatus = availabilityStatusesFor(
    [updated],
    activeEquipmentBookings
  ).get(updated.id);
  return res.json({
    success: true,
    message: 'Equipment listing updated successfully.',
    data: {
      equipment: {
        ...publicEquipment(updated),
        availabilityStatus
      }
    }
  });
};

export const deleteEquipment = async (req, res) => {
  const item = await findEquipment(req.params.id);
  if (!item) throw notFound('Equipment listing not found.');
  if (item.ownerId !== req.user.id) throw forbidden();
  const hasActiveBookings = await findRecord('bookings', (booking) =>
    booking.serviceType === 'EQUIPMENT' &&
    booking.serviceId === item.id &&
    ['Pending', 'Accepted'].includes(booking.status)
  );
  if (hasActiveBookings) {
    throw new AppError(409, 'Resolve pending or accepted rentals before deleting this listing.');
  }
  await removeRecord('equipment', item.id);
  await cleanupListingImage(item.imagePublicId);
  return res.status(204).send();
};

export const getMyBookings = async (req, res) => {
  const myBookings = (await filterRecords('bookings', (booking) =>
      booking.serviceType === 'EQUIPMENT' && booking.providerId === req.user.id
    ))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const equipmentListings = await listRecords('equipment');
  const equipmentById = new Map(equipmentListings.map((item) => [item.id, item]));
  const bookingsWithEquipmentName = myBookings.map((booking) => ({
    ...booking,
    equipmentName: equipmentById.get(booking.serviceId)?.equipmentName || 'Equipment listing removed'
  }));
  return res.json({
    success: true,
    message: 'Your equipment bookings retrieved successfully.',
    data: { count: bookingsWithEquipmentName.length, bookings: bookingsWithEquipmentName }
  });
};
