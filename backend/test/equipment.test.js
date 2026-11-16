import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-equipment-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { bookings, equipment, users }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);
const { config } = await import('../config/env.js');

const ownerId = randomUUID();
const farmerId = randomUUID();
const workerId = randomUUID();
const buyerId = randomUUID();
const ownerToken = jwt.sign({ sub: ownerId, role: 'equipment_owner' }, config.jwtSecret);
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, config.jwtSecret);
const workerToken = jwt.sign({ sub: workerId, role: 'worker' }, config.jwtSecret);
const buyerToken = jwt.sign({ sub: buyerId, role: 'buyer' }, config.jwtSecret);

let server;
let baseUrl;
let availableDate;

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
    { id: ownerId, name: 'Test Equipment Owner', role: 'equipment_owner', isVerified: true, isBlocked: false },
    { id: farmerId, name: 'Test Farmer', role: 'farmer', isVerified: true, isBlocked: false },
    { id: workerId, role: 'worker', isVerified: true, isBlocked: false },
    { id: buyerId, role: 'buyer', isVerified: true, isBlocked: false }
  );
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  availableDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('equipment listing permissions, availability, and rental history', async () => {
  assert.equal((await callApi('/api/equipment')).status, 401);
  assert.equal((await callApi('/api/equipment', { token: workerToken })).status, 403);
  assert.equal((await callApi('/api/equipment', { token: buyerToken })).status, 200);
  assert.equal((await callApi('/api/equipment/stats')).status, 401);

  const create = await callApi('/api/equipment', {
    method: 'POST',
    token: ownerToken,
    body: {
      equipmentName: 'Farm Tractor',
      category: 'Tractor',
      description: '55 HP tractor with operator option.',
      rentalRateType: 'daily',
      rentalPrice: 12000,
      location: 'Nashik',
      availableDates: [availableDate]
    }
  });
  assert.equal(create.status, 201);
  const listing = create.data.data.equipment;
  assert.equal(listing.ownerId, ownerId);
  const ownerDirectory = await callApi('/api/equipment', { token: ownerToken });
  assert.equal(ownerDirectory.data.data.equipment.find((item) => item.id === listing.id).isOwner, true);
  const farmerDirectory = await callApi('/api/equipment', { token: farmerToken });
  assert.equal(farmerDirectory.data.data.equipment.find((item) => item.id === listing.id).isOwner, false);
  const myListings = await callApi('/api/equipment/my-listings', { token: ownerToken });
  assert.equal(myListings.data.data.count, 1);
  assert.equal(myListings.data.data.equipment[0].availabilityStatus, 'Available');
  assert.equal((await callApi('/api/equipment/my-listings', { token: farmerToken })).data.data.count, 0);
  assert.deepEqual((await callApi('/api/equipment/stats', { token: buyerToken })).data.data, {
    totalListings: 1,
    availableEquipment: 1
  });

  const directory = await callApi('/api/equipment?category=tractor&location=nash&search=farm', {
    token: farmerToken
  });
  assert.equal(directory.status, 200);
  assert.equal(directory.data.data.count, 1);
  assert.equal(directory.data.data.equipment[0].id, listing.id);
  assert.equal(directory.data.data.equipment[0].availabilityStatus, 'Available');

  const wrongRoleCreate = await callApi('/api/equipment', {
    method: 'POST',
    token: workerToken,
    body: {}
  });
  assert.equal(wrongRoleCreate.status, 403);
  const invalidImage = await callApi('/api/equipment', {
    method: 'POST',
    token: ownerToken,
    body: {
      equipmentName: 'Bad Listing',
      category: 'Sprayer',
      rentalRateType: 'hourly',
      rentalPrice: 10,
      location: 'Nashik',
      availableDates: [availableDate],
      imageUrl: 'javascript:alert(1)'
    }
  });
  assert.equal(invalidImage.status, 400);

  const notOwnerUpdate = await callApi(`/api/equipment/${listing.id}`, {
    method: 'PUT',
    token: farmerToken,
    body: { rentalPrice: 13000 }
  });
  assert.equal(notOwnerUpdate.status, 403);

  const pendingBookingResult = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: listing.id,
      bookingDate: availableDate,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(pendingBookingResult.status, 201);
  const pendingBookingId = pendingBookingResult.data.data.booking.id;
  const bookedDirectory = await callApi('/api/equipment/directory', { token: farmerToken });
  assert.equal(
    bookedDirectory.data.data.equipment.find((item) => item.id === listing.id).availabilityStatus,
    'Available'
  );
  const availableListing = await callApi('/api/equipment', { token: farmerToken });
  assert.equal(
    availableListing.data.data.equipment.find((item) => item.id === listing.id).availabilityStatus,
    'Available'
  );
  const completedBookingId = randomUUID();
  bookings.push({
    id: completedBookingId,
    farmerId,
    providerId: ownerId,
    serviceType: 'EQUIPMENT',
    serviceId: listing.id,
    bookingDate: availableDate,
    duration: 1,
    location: 'Nashik',
    totalPrice: 12000,
    status: 'Completed',
    createdAt: new Date().toISOString()
  });
  assert.deepEqual((await callApi('/api/equipment/stats', { token: buyerToken })).data.data, {
    totalListings: 1,
    availableEquipment: 1
  });

  const conflictingUpdate = await callApi(`/api/equipment/${listing.id}`, {
    method: 'PUT',
    token: ownerToken,
    body: { availableDates: ['2099-01-01'] }
  });
  assert.equal(conflictingUpdate.status, 409);

  const update = await callApi(`/api/equipment/${listing.id}`, {
    method: 'PUT',
    token: ownerToken,
    body: { rentalPrice: 13000, rentalRateType: 'hourly' }
  });
  assert.equal(update.status, 200);
  assert.equal(update.data.data.equipment.rentalPrice, 13000);
  assert.equal(update.data.data.equipment.rentalRateType, 'hourly');

  const history = await callApi('/api/equipment/my-bookings', { token: ownerToken });
  assert.equal(history.data.data.count, 2);
  assert.equal(history.data.data.bookings.some((booking) => booking.status === 'Completed'), true);
  assert.equal((await callApi('/api/equipment/my-bookings', { token: farmerToken })).data.data.count, 0);

  const blockedDelete = await callApi(`/api/equipment/${listing.id}`, {
    method: 'DELETE',
    token: ownerToken
  });
  assert.equal(blockedDelete.status, 409);
  const cancelledBooking = await callApi(`/api/bookings/${pendingBookingId}/cancel`, {
    method: 'PUT',
    token: farmerToken
  });
  assert.equal(cancelledBooking.status, 200);
  const availableDirectory = await callApi('/api/equipment/directory', { token: farmerToken });
  assert.equal(
    availableDirectory.data.data.equipment.find((item) => item.id === listing.id).availabilityStatus,
    'Available'
  );
  assert.deepEqual((await callApi('/api/equipment/stats', { token: buyerToken })).data.data, {
    totalListings: 1,
    availableEquipment: 1
  });
  const deleted = await callApi(`/api/equipment/${listing.id}`, {
    method: 'DELETE',
    token: ownerToken
  });
  assert.equal(deleted.status, 204);
  assert.equal((await callApi(`/api/equipment/${listing.id}`, { token: farmerToken })).status, 404);
  assert.equal(equipment.length, 0);
  assert.deepEqual((await callApi('/api/equipment/stats', { token: buyerToken })).data.data, {
    totalListings: 0,
    availableEquipment: 0
  });
  assert.equal((await callApi('/api/equipment/my-bookings', { token: ownerToken }))
    .data.data.bookings.find((booking) => booking.id === completedBookingId).equipmentName,
  'Equipment listing removed');

  const farmerListingResponse = await callApi('/api/equipment', {
    method: 'POST',
    token: farmerToken,
    body: {
      equipmentName: 'Farmer-owned Seeder',
      category: 'Seeder',
      rentalRateType: 'daily',
      rentalPrice: 1500,
      location: 'Nashik',
      availableDates: [availableDate]
    }
  });
  assert.equal(farmerListingResponse.status, 201);
  const farmerListing = farmerListingResponse.data.data.equipment;
  assert.equal(farmerListing.ownerId, farmerId);
  assert.equal((await callApi('/api/equipment/my-listings', { token: farmerToken })).data.data.count, 1);
  assert.equal((await callApi(`/api/equipment/${farmerListing.id}`, { token: buyerToken })).status, 200);

  const ownRental = await callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: farmerListing.id,
      bookingDate: availableDate,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal(ownRental.status, 400);
  assert.match(ownRental.data.message, /own equipment listing/i);

  const providerBookingId = randomUUID();
  bookings.push({
    id: providerBookingId,
    farmerId: ownerId,
    providerId: farmerId,
    serviceType: 'EQUIPMENT',
    serviceId: farmerListing.id,
    bookingDate: availableDate,
    bookingEndDate: availableDate,
    duration: 1,
    rateType: 'daily',
    unitPrice: 1500,
    location: 'Nashik',
    totalPrice: 1500,
    status: 'Pending',
    createdAt: new Date().toISOString()
  });
  const acceptedByFarmer = await callApi(`/api/bookings/${providerBookingId}/accept`, {
    method: 'PUT',
    token: farmerToken
  });
  assert.equal(acceptedByFarmer.status, 200);
  assert.equal(acceptedByFarmer.data.data.booking.status, 'Accepted');

  const additionalListing = await callApi('/api/equipment', {
    method: 'POST',
    token: ownerToken,
    body: {
      equipmentName: 'Shared Harvester',
      category: 'Harvester',
      rentalRateType: 'hourly',
      rentalPrice: 500,
      location: 'Pune',
      availableDates: [availableDate]
    }
  });
  assert.equal(additionalListing.status, 201);

  const equipmentDirectory = await callApi('/api/equipment/directory', { token: farmerToken });
  assert.equal(equipmentDirectory.status, 200);
  assert.equal(equipmentDirectory.data.data.count, 1);
  assert.equal(equipmentDirectory.data.data.equipment.some(
    (item) => item.id === farmerListing.id
  ), false);
  const sharedDirectoryListing = equipmentDirectory.data.data.equipment.find(
    (item) => item.id === additionalListing.data.data.equipment.id
  );
  assert.equal(sharedDirectoryListing.ownerName, 'Test Equipment Owner');
  assert.equal(sharedDirectoryListing.equipmentName, 'Shared Harvester');
  assert.equal(sharedDirectoryListing.rentalPrice, 500);
  assert.equal(sharedDirectoryListing.location, 'Pune');
  assert.equal(sharedDirectoryListing.availableDates.includes(availableDate), true);
  assert.equal(sharedDirectoryListing.isOwner, false);

  const allFarmerEquipment = await callApi(
    '/api/equipment/directory?includeOwned=true',
    { token: farmerToken }
  );
  const ownDirectoryListing = allFarmerEquipment.data.data.equipment.find(
    (item) => item.id === farmerListing.id
  );
  assert.equal(ownDirectoryListing.isOwner, true);

  assert.equal((await callApi(`/api/equipment/${sharedDirectoryListing.id}`, {
    method: 'DELETE',
    token: ownerToken
  })).status, 204);

  const perAcreListing = await callApi('/api/equipment', {
    method: 'POST',
    token: ownerToken,
    body: {
      equipmentName: 'Per-Acre Tractor',
      category: 'Tractor',
      rentalRateType: 'perAcre',
      rentalPrice: 900,
      location: 'Pune',
      availableDates: [availableDate]
    }
  });
  assert.equal(perAcreListing.status, 201);
  assert.equal(perAcreListing.data.data.equipment.rentalRateType, 'perAcre');
  assert.equal((await callApi(`/api/equipment/${perAcreListing.data.data.equipment.id}`, {
    method: 'DELETE',
    token: ownerToken
  })).status, 204);

  const secondAvailableDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const periodListingResponse = await callApi('/api/equipment', {
    method: 'POST',
    token: ownerToken,
    body: {
      equipmentName: 'Period Availability Tractor',
      category: 'Tractor',
      rentalRateType: 'daily',
      rentalPrice: 1000,
      location: 'Nashik',
      availableDates: [availableDate, secondAvailableDate]
    }
  });
  assert.equal(periodListingResponse.status, 201);
  const periodListing = periodListingResponse.data.data.equipment;
  const createPeriodBooking = (bookingDate) => callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: periodListing.id,
      bookingDate,
      duration: 1,
      location: 'Nashik'
    }
  });
  const firstPeriodBooking = await createPeriodBooking(availableDate);
  const secondPeriodBooking = await createPeriodBooking(secondAvailableDate);
  assert.equal(firstPeriodBooking.status, 201);
  assert.equal(secondPeriodBooking.status, 201);
  const fullyBookedDirectory = await callApi('/api/equipment/directory', { token: farmerToken });
  assert.equal(
    fullyBookedDirectory.data.data.equipment.find((item) => item.id === periodListing.id)
      .availabilityStatus,
    'Booked/Unavailable'
  );

  const cancelledPeriodBooking = await callApi(
    `/api/bookings/${firstPeriodBooking.data.data.booking.id}/cancel`,
    { method: 'PUT', token: farmerToken }
  );
  assert.equal(cancelledPeriodBooking.status, 200);
  const availableAfterCancellation = await callApi('/api/equipment/directory', { token: farmerToken });
  assert.equal(
    availableAfterCancellation.data.data.equipment.find((item) => item.id === periodListing.id)
      .availabilityStatus,
    'Available'
  );

  const replacementBooking = await createPeriodBooking(availableDate);
  assert.equal(replacementBooking.status, 201);
  const unavailableAgain = await callApi('/api/equipment', { token: farmerToken });
  assert.equal(
    unavailableAgain.data.data.equipment.find((item) => item.id === periodListing.id)
      .availabilityStatus,
    'Booked/Unavailable'
  );
  const acceptedPeriodBooking = await callApi(
    `/api/bookings/${secondPeriodBooking.data.data.booking.id}/accept`,
    { method: 'PUT', token: ownerToken }
  );
  assert.equal(acceptedPeriodBooking.status, 200);
  const completedPeriodBooking = await callApi(
    `/api/bookings/${secondPeriodBooking.data.data.booking.id}/complete`,
    { method: 'PUT', token: ownerToken }
  );
  assert.equal(completedPeriodBooking.status, 200);
  const availableAfterCompletion = await callApi('/api/equipment/directory', { token: farmerToken });
  assert.equal(
    availableAfterCompletion.data.data.equipment.find((item) => item.id === periodListing.id)
      .availabilityStatus,
    'Available'
  );
});

test('equipment date and hour windows restrict bookings and overlap checks', async () => {
  const create = async (equipmentName, rentalRateType, availableStartTime, availableEndTime) =>
    callApi('/api/equipment', {
      method: 'POST',
      token: ownerToken,
      body: {
        equipmentName,
        category: 'Tractor',
        rentalRateType,
        rentalPrice: 100,
        location: 'Nashik',
        availableStartDate: availableDate,
        availableEndDate: availableDate,
        availableStartTime,
        availableEndTime
      }
    });

  const hourlyCreation = await create('Scheduled Hourly Tractor', 'hourly', '08:00', '12:00');
  assert.equal(hourlyCreation.status, 201);
  const hourlyEquipment = hourlyCreation.data.data.equipment;
  assert.equal(hourlyEquipment.availableStartDate, availableDate);
  assert.equal(hourlyEquipment.availableEndDate, availableDate);
  assert.equal(hourlyEquipment.availableStartTime, '08:00');
  assert.equal(hourlyEquipment.availableEndTime, '12:00');
  assert.deepEqual(hourlyEquipment.availableDates, [availableDate]);

  const bookHourly = (startHour, duration) => callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: hourlyEquipment.id,
      bookingDate: availableDate,
      duration,
      startHour,
      location: 'Nashik'
    }
  });
  assert.equal((await bookHourly(7, 1)).status, 400);
  assert.equal((await bookHourly(8, 2)).status, 201);
  assert.equal((await bookHourly(9, 1)).status, 409);
  assert.equal((await bookHourly(10, 2)).status, 201);

  const fullyReserved = await callApi('/api/equipment', { token: farmerToken });
  assert.equal(
    fullyReserved.data.data.equipment.find((item) => item.id === hourlyEquipment.id)
      .availabilityStatus,
    'Booked/Unavailable'
  );
  const unavailableUpdate = await callApi(`/api/equipment/${hourlyEquipment.id}`, {
    method: 'PUT',
    token: ownerToken,
    body: {
      availableStartDate: availableDate,
      availableEndDate: availableDate,
      availableStartTime: '09:00',
      availableEndTime: '12:00'
    }
  });
  assert.equal(unavailableUpdate.status, 409);

  const dailyCreation = await create('Scheduled Daily Tractor', 'daily', '09:00', '17:00');
  assert.equal(dailyCreation.status, 201);
  const dailyEquipment = dailyCreation.data.data.equipment;
  const bookDaily = () => callApi('/api/bookings', {
    method: 'POST',
    token: farmerToken,
    body: {
      serviceType: 'EQUIPMENT',
      serviceId: dailyEquipment.id,
      bookingDate: availableDate,
      duration: 1,
      location: 'Nashik'
    }
  });
  assert.equal((await bookDaily()).status, 201);
  assert.equal((await bookDaily()).status, 409);
});
