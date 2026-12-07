import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-booking-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { bookings, users }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);
const { config } = await import('../config/env.js');

const farmerId = randomUUID();
const secondFarmerId = randomUUID();
const workerId = randomUUID();
const equipmentOwnerId = randomUUID();
const buyerId = randomUUID();
const adminId = randomUUID();
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, config.jwtSecret);
const secondFarmerToken = jwt.sign({ sub: secondFarmerId, role: 'farmer' }, config.jwtSecret);
const workerToken = jwt.sign({ sub: workerId, role: 'worker' }, config.jwtSecret);
const equipmentOwnerToken = jwt.sign(
  { sub: equipmentOwnerId, role: 'equipment_owner' },
  config.jwtSecret
);
const buyerToken = jwt.sign({ sub: buyerId, role: 'buyer' }, config.jwtSecret);

let server;
let baseUrl;
let dateOne;
let dateTwo;

const callApi = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, data };
};

before(async () => {
  users.push(
    { id: farmerId, name: 'Booking Farmer', mobileNumber: '+91 9888888888', role: 'farmer', isVerified: true, isBlocked: false },
    { id: secondFarmerId, name: 'Second Farmer', mobileNumber: '+91 9777777777', role: 'farmer', isVerified: true, isBlocked: false },
    { id: workerId, role: 'worker', isVerified: true, isBlocked: false },
    { id: equipmentOwnerId, name: 'Equipment Owner', mobileNumber: '+91 9666666666', role: 'equipment_owner', isVerified: true, isBlocked: false },
    { id: buyerId, role: 'buyer', isVerified: true, isBlocked: false },
    { id: adminId, role: 'admin', isVerified: true, isBlocked: false }
  );
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  dateOne = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  dateTwo = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('farmers book workers and equipment through provider status lifecycles', async () => {
  assert.equal((await callApi('/api/bookings')).status, 401);
  assert.equal((await callApi('/api/bookings', { token: buyerToken })).status, 200);

  const workerProfile = await callApi('/api/workers', {
    method: 'POST',
    token: workerToken,
    body: {
      fullName: 'Booking Test Worker',
      mobileNumber: '+91 9876543210',
      location: 'Nashik',
      skills: ['Harvesting'],
      wageType: 'daily',
      wageAmount: 500,
      experienceYears: 3,
      availableDates: [dateOne, dateTwo]
    }
  });
  assert.equal(workerProfile.status, 201);
  const buyerWorkerBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: buyerToken,
    body: {
      serviceType: 'WORKER',
      serviceId: workerProfile.data.data.worker.id,
      bookingDate: dateOne,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(buyerWorkerBooking.status, 403);

  const equipmentListing = await callApi('/api/equipment', {
    method: 'POST',
    token: equipmentOwnerToken,
    body: {
      equipmentName: 'Test Harvester',
      category: 'Harvester',
      description: 'Booking test listing',
      rentalRateType: 'daily',
      rentalPrice: 1200,
      location: 'Nashik',
      availableDates: [dateOne, dateTwo]
    }
  });
  assert.equal(equipmentListing.status, 201);

  const invalidType = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'TRACTOR',
      serviceId: equipmentListing.data.data.equipment.id,
      bookingDate: dateOne,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(invalidType.status, 400);

  const unavailableDate = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'WORKER',
      serviceId: workerProfile.data.data.worker.id,
      bookingDate: '2099-01-01',
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(unavailableDate.status, 409);

  const workerBookingResult = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'WORKER',
      serviceId: workerProfile.data.data.worker.id,
      workType: 'Harvesting',
      description: 'Harvest the north field and sort the produce.',
      bookingDate: dateOne,
      duration: 2,
      location: 'Nashik'
    }
  });
  assert.equal(workerBookingResult.status, 201);
  const workerBooking = workerBookingResult.data.data.booking;
  assert.equal(workerBooking.totalPrice, 1000);
  assert.equal(workerBooking.status, 'Pending');
  assert.equal(workerBooking.workType, 'Harvesting');
  assert.equal(workerBooking.description, 'Harvest the north field and sort the produce.');
  assert.equal(workerBooking.bookingEndDate, dateTwo);
  assert.equal(Object.hasOwn(workerBooking, 'requesterContactInformation'), false);
  const workerRequestNotification = await callApi('/api/notifications', { token: workerToken });
  assert.equal(workerRequestNotification.data.data.unreadCount, 1);
  assert.equal(
    workerRequestNotification.data.data.notifications[0].metadata.bookingId,
    workerBooking.id
  );

  const duplicate = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'WORKER',
      serviceId: workerProfile.data.data.worker.id,
      bookingDate: dateOne,
      duration: 2,
      location: 'Nashik'
    }
  });
  assert.equal(duplicate.status, 409);

  const overlappingPending = await callApi('/api/bookings', {
    method: 'POST',
    token: secondFarmerToken,
    body: {
      serviceType: 'WORKER',
      serviceId: workerProfile.data.data.worker.id,
      workType: 'Planting',
      description: 'Plant the west field.',
      bookingDate: dateTwo,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(overlappingPending.status, 409);

  const strangerRead = await callApi(`/api/bookings/${workerBooking.id}`, {
    token: secondFarmerToken
  });
  assert.equal(strangerRead.status, 403);
  assert.equal((await callApi('/api/bookings/my-bookings', { token: farmerToken }))
    .data.data.count, 1);
  assert.equal((await callApi('/api/bookings', { token: workerToken }))
    .data.data.bookings[0].id, workerBooking.id);

  const farmerAccept = await callApi(`/api/bookings/${workerBooking.id}/accept`, {
    method: 'PUT',
    token: farmerToken
  });
  assert.equal(farmerAccept.status, 403);
  const acceptedWorker = await callApi(`/api/bookings/${workerBooking.id}/accept`, {
    method: 'PUT',
    token: workerToken
  });
  assert.equal(acceptedWorker.status, 200);
  assert.equal(acceptedWorker.data.data.booking.status, 'Accepted');
  assert.equal(acceptedWorker.data.data.booking.requesterContactInformation, '+91 9888888888');
  assert.equal(acceptedWorker.data.data.booking.providerContactInformation, '+91 9876543210');
  const acceptedFarmerBooking = await callApi('/api/bookings/my-bookings', { token: farmerToken });
  assert.equal(acceptedFarmerBooking.data.data.bookings[0].providerContactInformation, '+91 9876543210');
  const farmerBookingNotification = await callApi('/api/notifications', { token: farmerToken });
  assert.equal(
    farmerBookingNotification.data.data.notifications
      .some((notification) =>
        notification.metadata.bookingId === workerBooking.id &&
        notification.type === 'booking_accepted'
      ),
    true
  );

  const conflictingBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: secondFarmerToken,
    body: {
      serviceType: 'WORKER',
      serviceId: workerProfile.data.data.worker.id,
      bookingDate: dateTwo,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(conflictingBooking.status, 409);

  const workerCompleted = await callApi(`/api/bookings/${workerBooking.id}/complete`, {
    method: 'PUT',
    token: workerToken
  });
  assert.equal(workerCompleted.status, 200);
  assert.equal(workerCompleted.data.data.booking.status, 'Completed');
  const completedNotification = await callApi('/api/notifications', { token: farmerToken });
  assert.equal(
    completedNotification.data.data.notifications
      .some((notification) =>
        notification.metadata.bookingId === workerBooking.id &&
        notification.type === 'booking_completed'
      ),
    true
  );
  assert.equal((await callApi('/api/workers/my-jobs', { token: workerToken }))
    .data.data.completedJobs.length, 1);

  const equipmentBookingResult = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: equipmentListing.data.data.equipment.id,
      bookingDate: dateOne,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(equipmentBookingResult.status, 201);
  const equipmentBooking = equipmentBookingResult.data.data.booking;
  assert.equal(equipmentBooking.providerId, equipmentOwnerId);
  assert.equal(equipmentBooking.totalPrice, 1200);
  const equipmentRequestNotification = await callApi('/api/notifications', {
    token: equipmentOwnerToken
  });
  assert.equal(
    equipmentRequestNotification.data.data.notifications
      .some((notification) =>
        notification.metadata.bookingId === equipmentBooking.id &&
        notification.type === 'booking_requested'
      ),
    true
  );
  const pendingAvailability = await callApi(
    `/api/equipment/${equipmentListing.data.data.equipment.id}/availability`,
    { token: farmerToken }
  );
  assert.equal(pendingAvailability.data.data.availability.reservedSlots.length, 24);
  const equipmentAccepted = await callApi(`/api/bookings/${equipmentBooking.id}/accept`, {
    method: 'PUT',
    token: equipmentOwnerToken
  });
  assert.equal(equipmentAccepted.status, 200);
  assert.equal(equipmentAccepted.data.data.booking.requesterContactInformation, '+91 9888888888');
  assert.equal(equipmentAccepted.data.data.booking.providerContactInformation, '+91 9666666666');
  const equipmentBookingConfirmation = await callApi('/api/notifications', {
    token: farmerToken
  });
  assert.equal(
    equipmentBookingConfirmation.data.data.notifications
      .some((notification) =>
        notification.metadata.bookingId === equipmentBooking.id &&
        notification.type === 'booking_accepted'
      ),
    true
  );
  const dailyAvailability = await callApi(
    `/api/equipment/${equipmentListing.data.data.equipment.id}/availability`,
    { token: farmerToken }
  );
  assert.equal(dailyAvailability.data.data.availability.reservedSlots.length, 24);
  assert.equal(
    dailyAvailability.data.data.availability.reservedSlots.includes(`${dateOne}:00`),
    true
  );

  const farmerCancelled = await callApi(`/api/bookings/${equipmentBooking.id}/cancel`, {
    method: 'PUT',
    token: farmerToken
  });
  assert.equal(farmerCancelled.status, 200);
  assert.equal(farmerCancelled.data.data.booking.status, 'Cancelled');
  const equipmentCancellationNotification = await callApi('/api/notifications', {
    token: equipmentOwnerToken
  });
  assert.equal(
    equipmentCancellationNotification.data.data.notifications
      .some((notification) =>
        notification.metadata.bookingId === equipmentBooking.id &&
        notification.type === 'booking_cancelled'
      ),
    true
  );
  const availabilityAfterCancellation = await callApi(
    `/api/equipment/${equipmentListing.data.data.equipment.id}/availability`,
    { token: farmerToken }
  );
  assert.deepEqual(
    availabilityAfterCancellation.data.data.availability.reservedSlots,
    []
  );
  assert.equal((await callApi('/api/equipment/my-bookings', { token: equipmentOwnerToken }))
    .data.data.bookings[0].status, 'Cancelled');

  const rejectedBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: secondFarmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: equipmentListing.data.data.equipment.id,
      bookingDate: dateTwo,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(rejectedBooking.status, 201);
  const rejected = await callApi(`/api/bookings/${rejectedBooking.data.data.booking.id}/reject`, {
    method: 'PUT',
    token: equipmentOwnerToken
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.data.booking.status, 'Rejected');

  const allAsAdmin = await callApi('/api/bookings', {
    token: jwt.sign({ sub: adminId, role: 'admin' }, config.jwtSecret)
  });
  assert.equal(allAsAdmin.status, 200);
  assert.equal(allAsAdmin.data.data.count, 3);
  assert.equal(
    Object.hasOwn(allAsAdmin.data.data.bookings.find((booking) => booking.id === workerBooking.id), 'providerContactInformation'),
    false
  );
  assert.equal(bookings.length, 3);
});

test('hourly equipment bookings reserve exact slots and release them when cancelled', async () => {
  const listingResponse = await callApi('/api/equipment', {
    method: 'POST',
    token: equipmentOwnerToken,
    body: {
      equipmentName: 'Hourly Tractor',
      category: 'Tractor',
      rentalRateType: 'hourly',
      rentalPrice: 350,
      location: 'Nashik',
      availableDates: [dateTwo]
    }
  });
  assert.equal(listingResponse.status, 201);
  const listing = listingResponse.data.data.equipment;
  assert.equal(listing.availableDates.length, 365);

  const initialAvailability = await callApi(
    `/api/equipment/${listing.id}/availability`,
    { token: farmerToken }
  );
  assert.equal(initialAvailability.status, 200);
  assert.deepEqual(initialAvailability.data.data.availability.reservedSlots, []);

  const firstBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateTwo,
      duration: 2,
      startHour: 9,
      location: 'Nashik'
    }
  });
  assert.equal(firstBooking.status, 201);
  assert.deepEqual(firstBooking.data.data.booking.reservedSlots, [
    `${dateTwo}:09`,
    `${dateTwo}:10`
  ]);
  assert.equal(firstBooking.data.data.booking.totalPrice, 700);

  const overlappingBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: secondFarmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateTwo,
      duration: 1,
      startHour: 10,
      location: 'Nashik'
    }
  });
  assert.equal(overlappingBooking.status, 409);

  const separateBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: buyerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateTwo,
      duration: 2,
      startHour: 11,
      location: 'Nashik'
    }
  });
  assert.equal(separateBooking.status, 201);

  const switchedToDaily = await callApi(`/api/equipment/${listing.id}`, {
    method: 'PUT',
    token: equipmentOwnerToken,
    body: { rentalRateType: 'daily' }
  });
  assert.equal(switchedToDaily.status, 200);
  const fullDayConflict = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateTwo,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(fullDayConflict.status, 409);

  const updatedAvailability = await callApi(
    `/api/equipment/${listing.id}/availability`,
    { token: farmerToken }
  );
  assert.deepEqual(
    updatedAvailability.data.data.availability.reservedSlots.slice(0, 4),
    [`${dateTwo}:09`, `${dateTwo}:10`, `${dateTwo}:11`, `${dateTwo}:12`]
  );

  const invalidOvernightBooking = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateTwo,
      duration: 2,
      startHour: 23,
      location: 'Nashik'
    }
  });
  assert.equal(invalidOvernightBooking.status, 400);

  const cancelled = await callApi(
    `/api/bookings/${firstBooking.data.data.booking.id}/cancel`,
    { method: 'PUT', token: farmerToken }
  );
  assert.equal(cancelled.status, 200);
  const availabilityAfterCancellation = await callApi(
    `/api/equipment/${listing.id}/availability`,
    { token: farmerToken }
  );
  assert.deepEqual(
    availabilityAfterCancellation.data.data.availability.reservedSlots,
    [`${dateTwo}:11`, `${dateTwo}:12`]
  );
});

test('per-acre equipment bookings charge by acreage and reserve the selected days', async () => {
  const listingResponse = await callApi('/api/equipment', {
    method: 'POST',
    token: equipmentOwnerToken,
    body: {
      equipmentName: 'Per-Acre Seeder',
      category: 'Seeder',
      rentalRateType: 'perAcre',
      rentalPrice: 350,
      location: 'Nashik',
      availableDates: [dateOne, dateTwo]
    }
  });
  assert.equal(listingResponse.status, 201);
  const listing = listingResponse.data.data.equipment;

  const missingAcreage = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateOne,
      duration: 2,
      location: 'Nashik'
    }
  });
  assert.equal(missingAcreage.status, 400);

  const bookingResponse = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: dateOne,
      duration: 2,
      acreage: 2.5,
      location: 'Nashik'
    }
  });
  assert.equal(bookingResponse.status, 201);
  assert.equal(bookingResponse.data.data.booking.acreage, 2.5);
  assert.equal(bookingResponse.data.data.booking.totalPrice, 875);
  assert.equal(bookingResponse.data.data.booking.reservedSlots.length, 48);
  assert.equal(
    bookingResponse.data.data.booking.reservedSlots.includes(`${dateTwo}:00`),
    true
  );
});
