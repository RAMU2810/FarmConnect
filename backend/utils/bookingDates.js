import { badRequest } from './errors.js';
import { requireAvailableDates } from './validation.js';

export const getBookingDates = (bookingDate, duration, rateType) => {
  const date = typeof bookingDate === 'string' ? bookingDate : '';
  const [validatedDate] = requireAvailableDates([date]);
  const maxDuration = rateType === 'hourly' ? 24 : 30;
  if (!Number.isInteger(duration) || duration < 1 || duration > maxDuration) {
    throw badRequest(`duration must be a whole number between 1 and ${maxDuration} ${rateType === 'hourly' ? 'hours' : 'days'}.`);
  }

  const dates = [];
  const current = new Date(`${validatedDate}T00:00:00Z`);
  const dayCount = rateType === 'hourly' ? 1 : duration;
  for (let offset = 0; offset < dayCount; offset += 1) {
    const requested = new Date(current);
    requested.setUTCDate(current.getUTCDate() + offset);
    dates.push(requested.toISOString().slice(0, 10));
  }
  return dates;
};

export const getDatesForBooking = (booking, fallbackRateType = 'daily') =>
  getBookingDates(
    booking.bookingDate,
    booking.duration || 1,
    booking.rateType || fallbackRateType
  );

const getEquipmentSlotKey = (date, hour) =>
  `${date}:${String(hour).padStart(2, '0')}`;

export const getEquipmentAvailableDates = (
  availableDates,
  availableStartDate,
  availableEndDate
) => {
  if (availableStartDate && availableEndDate) {
    const start = new Date(`${availableStartDate}T00:00:00Z`);
    const end = new Date(`${availableEndDate}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return [];
    }
    const dayCount = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
    if (dayCount > 365) return [];
    return Array.from({ length: dayCount }, (_, offset) => {
      const date = new Date(start);
      date.setUTCDate(start.getUTCDate() + offset);
      return date.toISOString().slice(0, 10);
    });
  }

  if (!Array.isArray(availableDates) || availableDates.length !== 1) {
    return availableDates || [];
  }
  const start = new Date(`${availableDates[0]}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return availableDates;
  return Array.from({ length: 365 }, (_, offset) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  });
};

export const getEquipmentHourRange = (
  availableStartTime = '00:00',
  availableEndTime = '24:00'
) => {
  const startHour = Number(availableStartTime.slice(0, 2));
  const endHour = availableEndTime === '24:00'
    ? 24
    : Number(availableEndTime.slice(0, 2));
  return { startHour, endHour };
};

export const getEquipmentReservationSlots = ({
  bookingDate,
  duration,
  rateType,
  startHour,
  availableStartTime = '00:00',
  availableEndTime = '24:00'
}) => {
  const dates = getBookingDates(bookingDate, duration, rateType);
  const { startHour: availableStartHour, endHour: availableEndHour } =
    getEquipmentHourRange(availableStartTime, availableEndTime);
  if (
    !Number.isInteger(availableStartHour) ||
    !Number.isInteger(availableEndHour) ||
    availableStartHour < 0 ||
    availableEndHour > 24 ||
    availableStartHour >= availableEndHour
  ) {
    throw badRequest('Equipment availability hours are invalid.');
  }

  const availableHours = Array.from(
    { length: availableEndHour - availableStartHour },
    (_, offset) => availableStartHour + offset
  );
  if (rateType === 'hourly') {
    if (!Number.isInteger(startHour) || startHour < 0 || startHour > 23) {
      throw badRequest('startHour must be a whole hour from 0 to 23.');
    }
    if (startHour < availableStartHour || duration > availableEndHour - startHour) {
      throw badRequest('The selected hourly rental must fit within equipment availability hours.');
    }
    if (duration > 24 - startHour) {
      throw badRequest('An hourly booking must fit within the selected day.');
    }
    return Array.from({ length: duration }, (_, offset) =>
      getEquipmentSlotKey(dates[0], startHour + offset)
    );
  }
  return dates.flatMap((date) =>
    availableHours.map((hour) => getEquipmentSlotKey(date, hour))
  );
};

export const getEquipmentReservedSlotsForBooking = (booking) => {
  if (Array.isArray(booking.reservedSlots) && booking.reservedSlots.length) {
    return booking.reservedSlots;
  }

  const rateType = booking.rateType || 'daily';
  const duration = Number.isInteger(booking.duration) && booking.duration > 0
    ? booking.duration
    : 1;
  const date = typeof booking.bookingDate === 'string' ? booking.bookingDate : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];

  const dateCount = rateType === 'hourly' ? 1 : Math.min(duration, 30);
  const start = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return [];
  const dates = Array.from({ length: dateCount }, (_, offset) => {
    const current = new Date(start);
    current.setUTCDate(start.getUTCDate() + offset);
    return current.toISOString().slice(0, 10);
  });

  if (
    rateType === 'hourly' &&
    Number.isInteger(booking.startHour) &&
    booking.startHour >= 0 &&
    booking.startHour <= 23 &&
    duration <= 24 - booking.startHour
  ) {
    return Array.from({ length: duration }, (_, offset) =>
      getEquipmentSlotKey(date, booking.startHour + offset)
    );
  }

  return dates.flatMap((currentDate) =>
    Array.from({ length: 24 }, (_, hour) => getEquipmentSlotKey(currentDate, hour))
  );
};

export const bookingDatesOverlap = (first, second) => {
  const firstDates = getDatesForBooking(first);
  const secondDates = getDatesForBooking(second);
  return firstDates.some((date) => secondDates.includes(date));
};
