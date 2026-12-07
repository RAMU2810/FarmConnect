import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-job-tests';
process.env.NODE_ENV = 'test';

const { enableInMemoryRepositoryForTests } = await import('../data/repository.js');
enableInMemoryRepositoryForTests();
const [{ default: app }, { jobs, users, workers }] = await Promise.all([
  import('../app.js'),
  import('../data/store.js')
]);
const { config } = await import('../config/env.js');

const farmerId = randomUUID();
const otherFarmerId = randomUUID();
const workerId = randomUUID();
const otherWorkerId = randomUUID();
const workerToken = jwt.sign({ sub: workerId, role: 'worker' }, config.jwtSecret);
const otherWorkerToken = jwt.sign({ sub: otherWorkerId, role: 'worker' }, config.jwtSecret);
const farmerToken = jwt.sign({ sub: farmerId, role: 'farmer' }, config.jwtSecret);
const otherFarmerToken = jwt.sign({ sub: otherFarmerId, role: 'farmer' }, config.jwtSecret);

let server;
let baseUrl;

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

const validJob = (overrides = {}) => ({
  title: 'Paddy field planting',
  category: 'Paddy Plantation',
  description: 'Plant seedlings in the north field.',
  location: 'Nashik',
  salaryPerDay: 700,
  workersRequired: 1,
  duration: '3 days',
  startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  skills: ['Planting', 'Field work'],
  contactInformation: '+91 9876543210',
  ...overrides
});

before(async () => {
  users.push(
    { id: farmerId, name: 'Test Farmer', mobileNumber: '+91 9888888888', role: 'farmer', isVerified: true, isBlocked: false },
    { id: otherFarmerId, name: 'Other Farmer', mobileNumber: '+91 9777777777', role: 'farmer', isVerified: true, isBlocked: false },
    {
      id: workerId,
      name: 'Test Worker',
      mobileNumber: '+91 9000000000',
      skills: ['Planting', 'Harvesting'],
      role: 'worker',
      isVerified: true,
      isBlocked: false
    },
    {
      id: otherWorkerId,
      name: 'Other Worker',
      mobileNumber: '+91 9111111111',
      skills: ['Planting'],
      role: 'worker',
      isVerified: true,
      isBlocked: false
    }
  );
  workers.push(
    { id: randomUUID(), userId: workerId, fullName: 'Test Worker', mobileNumber: '+91 9000000000' },
    { id: randomUUID(), userId: otherWorkerId, fullName: 'Other Worker', mobileNumber: '+91 9111111111' }
  );
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())
  );
});

test('farmers own their jobs and worker applications transition into tasks', async () => {
  assert.equal((await callApi('/api/jobs/mine')).status, 401);
  assert.equal((await callApi('/api/jobs', {
    method: 'POST',
    token: workerToken,
    body: validJob()
  })).status, 403);
  assert.equal((await callApi('/api/jobs', {
    method: 'POST',
    token: farmerToken,
    body: validJob({ category: 'Unlisted work' })
  })).status, 400);

  const created = await callApi('/api/jobs', {
    method: 'POST',
    token: farmerToken,
    body: validJob()
  });
  assert.equal(created.status, 201);
  const job = created.data.data.job;
  assert.equal(job.status, 'Open');
  assert.equal(job.farmerId, farmerId);

  assert.equal((await callApi('/api/jobs/mine', { token: otherFarmerToken }))
    .data.data.count, 0);
  assert.equal((await callApi(`/api/jobs/${job.id}`, {
    method: 'PATCH',
    token: otherFarmerToken,
    body: { title: 'Unauthorized edit' }
  })).status, 403);
  assert.equal((await callApi(`/api/jobs/${job.id}/applications`, {
    token: otherFarmerToken
  })).status, 403);

  const available = await callApi('/api/jobs/available', { token: workerToken });
  assert.equal(available.status, 200);
  assert.equal(available.data.data.jobs[0].applied, false);
  assert.equal(Object.hasOwn(available.data.data.jobs[0], 'applications'), false);
  assert.equal(Object.hasOwn(available.data.data.jobs[0], 'contactInformation'), false);

  const application = await callApi(`/api/jobs/${job.id}/applications`, {
    method: 'POST',
    token: workerToken,
    body: {}
  });
  assert.equal(application.status, 201);
  assert.equal(application.data.data.application.workerName, 'Test Worker');
  assert.equal(application.data.data.application.contactInformation, '+91 9000000000');
  assert.deepEqual(application.data.data.application.skills, ['Planting', 'Harvesting']);
  const farmerNotifications = await callApi('/api/notifications', { token: farmerToken });
  assert.equal(farmerNotifications.status, 200);
  assert.equal(farmerNotifications.data.data.count, 1);
  assert.equal(farmerNotifications.data.data.notifications[0].workerName, 'Test Worker');
  assert.equal(farmerNotifications.data.data.notifications[0].jobTitle, job.title);
  assert.equal(farmerNotifications.data.data.notifications[0].type, 'job_application');
  assert.equal(
    farmerNotifications.data.data.notifications[0].applicationDate,
    application.data.data.application.appliedAt
  );
  assert.equal(farmerNotifications.data.data.unreadCount, 1);
  assert.equal((await callApi('/api/notifications', { token: otherFarmerToken }))
    .data.data.count, 0);
  const workerNotifications = await callApi('/api/notifications', { token: workerToken });
  assert.equal(workerNotifications.status, 200);
  assert.equal(workerNotifications.data.data.count, 0);
  assert.equal((await callApi(`/api/jobs/${job.id}/applications`, {
    method: 'POST',
    token: workerToken,
    body: {}
  })).status, 409);

  const pendingTasks = await callApi('/api/jobs/my-applications', { token: workerToken });
  assert.equal(pendingTasks.data.data.count, 1);
  assert.equal(pendingTasks.data.data.applications[0].job.title, job.title);
  assert.equal(pendingTasks.data.data.applications[0].application.status, 'Pending');
  assert.equal(pendingTasks.data.data.applications[0].job.farmerContactInformation, '');

  const applications = await callApi(`/api/jobs/${job.id}/applications`, {
    token: farmerToken
  });
  assert.equal(applications.data.data.count, 1);
  assert.equal(applications.data.data.applications[0].contactInformation, '');
  const farmerJobsBeforeAcceptance = await callApi('/api/jobs/mine', { token: farmerToken });
  assert.equal(farmerJobsBeforeAcceptance.data.data.jobs[0].applications[0].contactInformation, '');
  const applicationId = applications.data.data.applications[0].id;
  const accepted = await callApi(`/api/jobs/${job.id}/applications/${applicationId}/status`, {
    method: 'PATCH',
    token: farmerToken,
    body: { status: 'Accepted' }
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.data.job.status, 'Filled');
  assert.equal(accepted.data.data.application.contactInformation, '+91 9000000000');
  assert.equal(applications.data.data.applications[0].contactInformation, '');
  const acceptedApplications = await callApi(`/api/jobs/${job.id}/applications`, { token: farmerToken });
  assert.equal(acceptedApplications.data.data.applications[0].contactInformation, '+91 9000000000');
  const assignmentNotifications = await callApi('/api/notifications', { token: workerToken });
  assert.equal(assignmentNotifications.data.data.unreadCount, 1);
  assert.equal(
    assignmentNotifications.data.data.notifications[0].type,
    'application_accepted'
  );

  const tasks = await callApi('/api/jobs/my-applications', { token: workerToken });
  assert.equal(tasks.data.data.count, 1);
  assert.equal(tasks.data.data.applications[0].application.status, 'Accepted');
  assert.equal(tasks.data.data.applications[0].job.farmerContactInformation, '+91 9888888888');

  const started = await callApi(`/api/jobs/${job.id}/applications/${applicationId}/task`, {
    method: 'PATCH',
    token: workerToken,
    body: { status: 'In Progress' }
  });
  assert.equal(started.status, 200);
  assert.equal(started.data.data.job.status, 'In Progress');

  const completed = await callApi(`/api/jobs/${job.id}/applications/${applicationId}/task`, {
    method: 'PATCH',
    token: workerToken,
    body: { status: 'Completed' }
  });
  assert.equal(completed.data.data.job.status, 'Completed');
  assert.equal((await callApi(`/api/jobs/${job.id}`, {
    method: 'DELETE',
    token: farmerToken
  })).status, 409);

  const rejectedJobResult = await callApi('/api/jobs', {
    method: 'POST',
    token: farmerToken,
    body: validJob({ title: 'Seasonal weed removal', workersRequired: 2 })
  });
  const rejectedJob = rejectedJobResult.data.data.job;
  const rejectedApplicationResult = await callApi(`/api/jobs/${rejectedJob.id}/applications`, {
    method: 'POST',
    token: workerToken,
    body: {}
  });
  const rejectedApplication = rejectedApplicationResult.data.data.application;
  const rejected = await callApi(
    `/api/jobs/${rejectedJob.id}/applications/${rejectedApplication.id}/status`,
    {
      method: 'PATCH',
      token: farmerToken,
      body: { status: 'Rejected' }
    }
  );
  assert.equal(rejected.status, 200);
  const updatedTasks = await callApi('/api/jobs/my-applications', { token: workerToken });
  assert.equal(updatedTasks.data.data.count, 2);
  assert.equal(
    updatedTasks.data.data.applications.find((entry) => entry.job.id === rejectedJob.id).application.status,
    'Rejected'
  );

  const closedJobResult = await callApi('/api/jobs', {
    method: 'POST',
    token: farmerToken,
    body: validJob({ title: 'Seasonal irrigation', workersRequired: 2 })
  });
  const closedJob = closedJobResult.data.data.job;
  assert.equal((await callApi(`/api/jobs/${closedJob.id}`, {
    method: 'PATCH',
    token: farmerToken,
    body: { status: 'Closed' }
  })).data.data.job.status, 'Closed');
  assert.equal((await callApi(`/api/jobs/${closedJob.id}/applications`, {
    method: 'POST',
    token: workerToken,
    body: {}
  })).status, 409);
  assert.equal((await callApi(`/api/jobs/${closedJob.id}`, {
    method: 'DELETE',
    token: farmerToken
  })).status, 204);
  assert.equal(jobs.length, 2);

  const withdrawJobResult = await callApi('/api/jobs', {
    method: 'POST',
    token: farmerToken,
    body: validJob({ title: 'Seasonal planting withdrawal' })
  });
  const withdrawJob = withdrawJobResult.data.data.job;
  const withdrawApplicationResult = await callApi(
    `/api/jobs/${withdrawJob.id}/applications`,
    { method: 'POST', token: workerToken, body: {} }
  );
  const withdrawApplication = withdrawApplicationResult.data.data.application;
  const applicationPath = `/api/jobs/${withdrawJob.id}/applications/${withdrawApplication.id}`;

  assert.equal((await callApi(applicationPath, {
    method: 'DELETE',
    token: otherWorkerToken
  })).status, 403);
  assert.equal((await callApi(applicationPath, {
    method: 'DELETE',
    token: farmerToken
  })).status, 403);
  const withdrawn = await callApi(applicationPath, {
    method: 'DELETE',
    token: workerToken
  });
  assert.equal(withdrawn.status, 200);
  assert.equal(withdrawn.data.data.job.id, withdrawJob.id);
  assert.equal(withdrawn.data.data.job.applied, false);

  const farmerApplications = await callApi(
    `/api/jobs/${withdrawJob.id}/applications`,
    { token: farmerToken }
  );
  assert.equal(farmerApplications.data.data.count, 0);

  const farmerNotificationsAfterWithdrawal = await callApi('/api/notifications', {
    token: farmerToken
  });
  const applicationEvents = farmerNotificationsAfterWithdrawal.data.data.notifications
    .filter((notification) => notification.applicationId === withdrawApplication.id);
  assert.equal(applicationEvents.length, 2);
  assert.deepEqual(
    applicationEvents.map((notification) => notification.type).sort(),
    ['application_withdrawn', 'job_application']
  );
  const withdrawalNotification = applicationEvents.find(
    (notification) => notification.type === 'application_withdrawn'
  );
  assert.equal(withdrawalNotification.workerName, 'Test Worker');
  assert.equal(withdrawalNotification.jobTitle, withdrawJob.title);
  assert.equal(withdrawalNotification.applicationDate, withdrawApplication.appliedAt);
  assert.ok(withdrawalNotification.createdAt >= withdrawApplication.appliedAt);

  const workerApplicationsAfterWithdrawal = await callApi('/api/jobs/my-applications', {
    token: workerToken
  });
  assert.equal(workerApplicationsAfterWithdrawal.data.data.count, 2);
  assert.equal(
    workerApplicationsAfterWithdrawal.data.data.applications
      .some((entry) => entry.job.id === withdrawJob.id),
    false
  );

  const availableAfterWithdrawal = await callApi('/api/jobs/available', {
    token: workerToken
  });
  assert.equal(
    availableAfterWithdrawal.data.data.jobs
      .some((availableJob) => availableJob.id === withdrawJob.id && !availableJob.applied),
    true
  );

  const acceptedJobResult = await callApi('/api/jobs', {
    method: 'POST',
    token: farmerToken,
    body: validJob({ title: 'Seasonal harvest withdrawal' })
  });
  const acceptedJob = acceptedJobResult.data.data.job;
  const acceptedApplicationResult = await callApi(
    `/api/jobs/${acceptedJob.id}/applications`,
    { method: 'POST', token: workerToken, body: {} }
  );
  const acceptedApplication = acceptedApplicationResult.data.data.application;
  assert.equal((await callApi(
    `/api/jobs/${acceptedJob.id}/applications/${acceptedApplication.id}/status`,
    { method: 'PATCH', token: farmerToken, body: { status: 'Accepted' } }
  )).status, 200);
  const acceptedApplicationDeletion = await callApi(
    `/api/jobs/${acceptedJob.id}/applications/${acceptedApplication.id}`,
    { method: 'DELETE', token: workerToken }
  );
  assert.equal(acceptedApplicationDeletion.status, 200);
  assert.equal(acceptedApplicationDeletion.data.data.job.id, acceptedJob.id);
  assert.equal((await callApi(`/api/jobs/${acceptedJob.id}/applications`, {
    token: farmerToken
  })).data.data.count, 0);
  assert.equal((await callApi(`/api/jobs/${acceptedJob.id}`, {
    token: farmerToken
  })).data.data.job.id, acceptedJob.id);
  assert.equal((await callApi('/api/jobs/my-applications', {
    token: workerToken
  })).data.data.applications.some((entry) => entry.job.id === acceptedJob.id), false);
  assert.equal(jobs.length, 4);
});
