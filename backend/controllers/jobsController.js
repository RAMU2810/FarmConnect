import { randomUUID } from 'node:crypto';
import {
  filterRecords,
  findRecord,
  insertRecord,
  removeRecord,
  updateRecord,
  withTransaction
} from '../data/repository.js';
import { createNotification } from '../services/notificationService.js';
import { AppError, badRequest, forbidden, notFound } from '../utils/errors.js';
import { requirePositiveNumber, requireString } from '../utils/validation.js';

export const jobCategories = [
  'Paddy Plantation',
  'Crop Harvesting',
  'Irrigation Work',
  'Weed Removal',
  'Fertilizer Application',
  'Tractor Driver',
  'Vegetable Picking',
  'Land Preparation'
];

const acceptedStatuses = ['Accepted', 'In Progress', 'Completed'];

const validateSkills = (value) => {
  const skills = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : null;
  if (!skills || skills.length < 1 || skills.length > 30) {
    throw badRequest('skills must contain between 1 and 30 skills.');
  }
  const normalized = skills.map((skill) => requireString(skill, 'skill', { max: 60 }));
  return [...new Map(normalized.map((skill) => [skill.toLowerCase(), skill])).values()];
};

const validateStartDate = (value) => {
  const date = requireString(value, 'startDate', { max: 10 });
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
  ) {
    throw badRequest('startDate must be a valid date in YYYY-MM-DD format.');
  }
  return date;
};

const validateJob = (body, existing = {}) => {
  const value = (field) => body[field] === undefined ? existing[field] : body[field];
  const category = requireString(value('category'), 'category', { max: 80 });
  if (!jobCategories.includes(category)) {
    throw badRequest('category must be one of the supported job categories.');
  }

  const salaryPerDay = requirePositiveNumber(value('salaryPerDay'), 'salaryPerDay');
  if (salaryPerDay > Number.MAX_SAFE_INTEGER) {
    throw badRequest('salaryPerDay is outside the supported range.');
  }
  const workersRequired = requirePositiveNumber(value('workersRequired'), 'workersRequired');
  if (!Number.isInteger(workersRequired) || workersRequired > 10000) {
    throw badRequest('workersRequired must be a whole number from 1 to 10000.');
  }

  return {
    title: requireString(value('title'), 'title', { max: 120 }),
    category,
    description: requireString(value('description'), 'description', { max: 3000 }),
    location: requireString(value('location'), 'location', { max: 200 }),
    salaryPerDay,
    workersRequired,
    duration: requireString(value('duration'), 'duration', { max: 100 }),
    startDate: validateStartDate(value('startDate')),
    skills: validateSkills(value('skills')),
    contactInformation: requireString(value('contactInformation'), 'contactInformation', { max: 150 })
  };
};

const countAccepted = (applications) =>
  applications.filter((application) => acceptedStatuses.includes(application.status)).length;

const getJobStatus = (job, applications, workersRequired) => {
  if (job.status === 'Closed') return 'Closed';
  const accepted = applications.filter((application) =>
    acceptedStatuses.includes(application.status)
  );
  if (accepted.length > 0 && accepted.every((application) => application.status === 'Completed')) {
    return 'Completed';
  }
  if (applications.some((application) => application.status === 'In Progress')) {
    return 'In Progress';
  }
  return accepted.length >= workersRequired && accepted.length > 0 ? 'Filled' : 'Open';
};

const publicJob = (job, { includeApplications = true, workerId } = {}) => {
  const result = { ...job };
  delete result.contactInformation;
  if (!includeApplications) {
    delete result.applications;
    delete result.farmerId;
    result.applied = job.applications.some((application) => application.workerId === workerId);
  }
  return result;
};

const jobForOwner = async (job) => {
  const workerIds = new Set(job.applications.map((application) => application.workerId));
  const users = await filterRecords('users', (user) => workerIds.has(user.id));
  const userById = new Map(users.map((user) => [user.id, user]));
  return {
    ...job,
    applications: job.applications.map((application) => ({
      ...application,
      contactInformation: acceptedStatuses.includes(application.status)
        ? userById.get(application.workerId)?.mobileNumber || application.contactInformation
        : ''
    }))
  };
};

const jobForWorker = async (job, application) => {
  const result = publicJob(job, { includeApplications: false, workerId: application.workerId });
  if (acceptedStatuses.includes(application.status)) {
    const farmer = await findRecord('users', (user) => user.id === job.farmerId);
    result.farmerContactInformation = farmer?.mobileNumber || '';
  } else {
    result.farmerContactInformation = '';
  }
  return result;
};

const findJob = async (id) => {
  const job = await findRecord('jobs', (entry) => entry.id === id);
  if (!job) throw notFound('Job not found.');
  return job;
};

const requireOwner = (job, user) => {
  if (job.farmerId !== user.id) throw forbidden();
};

export const createJob = async (req, res) => {
  const job = {
    id: randomUUID(),
    farmerId: req.user.id,
    farmerName: req.user.name || 'Farmer',
    ...validateJob(req.body || {}),
    status: 'Open',
    applications: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  await insertRecord('jobs', job);
  return res.status(201).json({
    success: true,
    message: 'Job posted successfully.',
    data: { job }
  });
};

export const listMyJobs = async (req, res) => {
  const jobs = (await filterRecords('jobs', (job) => job.farmerId === req.user.id))
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  return res.json({
    success: true,
    message: 'Your jobs retrieved successfully.',
    data: { count: jobs.length, jobs: await Promise.all(jobs.map(jobForOwner)) }
  });
};

export const listAvailableJobs = async (req, res) => {
  const jobs = (await filterRecords('jobs', (job) => job.status === 'Open'))
    .sort((first, second) => first.startDate.localeCompare(second.startDate));
  return res.json({
    success: true,
    message: 'Available jobs retrieved successfully.',
    data: {
      count: jobs.length,
      jobs: jobs.map((job) => publicJob(job, {
        includeApplications: false,
        workerId: req.user.id
      }))
    }
  });
};

export const getJob = async (req, res) => {
  const job = await findJob(req.params.id);
  if (req.user.role === 'farmer') {
    requireOwner(job, req.user);
    return res.json({
      success: true,
      message: 'Job retrieved successfully.',
      data: { job: await jobForOwner(job) }
    });
  }
  if (job.status !== 'Open') throw notFound('Job not found.');
  return res.json({
    success: true,
    message: 'Job retrieved successfully.',
    data: { job: publicJob(job, { includeApplications: false, workerId: req.user.id }) }
  });
};

export const updateJob = async (req, res) => {
  const job = await findJob(req.params.id);
  requireOwner(job, req.user);
  const body = req.body || {};
  const editableFields = [
    'title', 'category', 'description', 'location', 'salaryPerDay',
    'workersRequired', 'duration', 'startDate', 'skills', 'contactInformation'
  ];
  if (!editableFields.some((field) => Object.hasOwn(body, field)) && body.status !== 'Closed') {
    throw badRequest('Provide job details to update or set the status to Closed.');
  }
  if (body.status !== undefined && body.status !== 'Closed') {
    throw badRequest('A job can only be closed from this action.');
  }
  const values = editableFields.some((field) => Object.hasOwn(body, field))
    ? validateJob(body, job)
    : {};
  const workersRequired = values.workersRequired ?? job.workersRequired;
  if (countAccepted(job.applications) > workersRequired) {
    throw new AppError(409, 'Workers required cannot be lower than the number of accepted workers.');
  }
  const updatedAt = new Date().toISOString();
  const updated = await updateRecord('jobs', job.id, {
    ...values,
    status: body.status === 'Closed'
      ? 'Closed'
      : getJobStatus(job, job.applications, workersRequired),
    updatedAt
  });
  return res.json({
    success: true,
    message: body.status === 'Closed' ? 'Job closed successfully.' : 'Job updated successfully.',
    data: { job: await jobForOwner(updated) }
  });
};

export const deleteJob = async (req, res) => {
  const job = await findJob(req.params.id);
  requireOwner(job, req.user);
  if (job.applications.some((application) => acceptedStatuses.includes(application.status))) {
    throw new AppError(409, 'Jobs with accepted workers cannot be deleted.');
  }
  await removeRecord('jobs', job.id);
  return res.status(204).send();
};

export const applyForJob = async (req, res) => {
  const job = await findJob(req.params.id);
  if (job.status !== 'Open') throw new AppError(409, 'This job is no longer open for applications.');
  if (job.farmerId === req.user.id) throw forbidden('You cannot apply for your own job.');
  const worker = await findRecord('workers', (entry) => entry.userId === req.user.id);
  if (job.applications.some((application) => application.workerId === req.user.id)) {
    throw new AppError(409, 'You have already applied for this job.');
  }

  const workerName = worker?.fullName || req.user.name;
  const contactInformation = worker?.mobileNumber || req.user.mobileNumber;
  const skills = worker?.skills?.length ? worker.skills : req.user.skills || [];
  if (!workerName || !contactInformation || skills.length === 0) {
    throw new AppError(
      400,
      'Add your name, phone number, and at least one skill in My Profile before applying.'
    );
  }

  const application = {
    id: randomUUID(),
    workerId: req.user.id,
    workerName,
    contactInformation,
    skills,
    status: 'Pending',
    appliedAt: new Date().toISOString()
  };
  const notification = {
    recipientId: job.farmerId,
    recipientRole: 'farmer',
    farmerId: job.farmerId,
    type: 'job_application',
    message: `${workerName} applied for ${job.title}.`,
    relatedId: job.id,
    metadata: { jobId: job.id, applicationId: application.id },
    workerName,
    jobId: job.id,
    jobTitle: job.title,
    applicationId: application.id,
    applicationDate: application.appliedAt,
    createdAt: application.appliedAt
  };
  const applications = [...job.applications, application];
  const updated = await withTransaction(async (session) => {
    const updatedJob = await updateRecord('jobs', job.id, {
      applications,
      updatedAt: new Date().toISOString()
    }, { session });
    if (!updatedJob) throw notFound('Job not found.');
    await createNotification(notification, { session });
    return updatedJob;
  });
  return res.status(201).json({
    success: true,
    message: 'Application submitted successfully.',
    data: { application, job: publicJob(updated, { includeApplications: false, workerId: req.user.id }) }
  });
};

export const listJobApplications = async (req, res) => {
  const job = await findJob(req.params.id);
  requireOwner(job, req.user);
  const serializedJob = await jobForOwner(job);
  return res.json({
    success: true,
    message: 'Job applications retrieved successfully.',
    data: { count: serializedJob.applications.length, applications: serializedJob.applications }
  });
};

export const updateApplicationStatus = async (req, res) => {
  const job = await findJob(req.params.id);
  requireOwner(job, req.user);
  const application = job.applications.find((entry) => entry.id === req.params.applicationId);
  if (!application) throw notFound('Application not found.');
  if (application.status !== 'Pending') {
    throw new AppError(409, 'Only pending applications can be accepted or rejected.');
  }
  const status = req.body?.status;
  if (!['Accepted', 'Rejected'].includes(status)) {
    throw badRequest('status must be Accepted or Rejected.');
  }
  if (status === 'Accepted' && countAccepted(job.applications) >= job.workersRequired) {
    throw new AppError(409, 'The job already has the required number of workers.');
  }
  const applications = job.applications.map((entry) =>
    entry.id === application.id ? { ...entry, status } : entry
  );
  const updatedAt = new Date().toISOString();
  const updated = await withTransaction(async (session) => {
    const updatedJob = await updateRecord('jobs', job.id, {
      applications,
      status: getJobStatus(job, applications, job.workersRequired),
      updatedAt
    }, { session });
    if (!updatedJob) throw notFound('Job not found.');
    await createNotification({
      recipientId: application.workerId,
      recipientRole: 'worker',
      type: status === 'Accepted' ? 'application_accepted' : 'application_rejected',
      message: status === 'Accepted'
        ? `Your application for ${job.title} was accepted. You are assigned to this job.`
        : `Your application for ${job.title} was rejected.`,
      relatedId: job.id,
      metadata: { jobId: job.id, applicationId: application.id, status },
      createdAt: updatedAt
    }, { session });
    return updatedJob;
  });
  const serializedJob = await jobForOwner(updated);
  const serializedApplication = serializedJob.applications.find((entry) => entry.id === application.id);
  return res.json({
    success: true,
    message: `Application ${status.toLowerCase()} successfully.`,
    data: { application: serializedApplication, job: serializedJob }
  });
};

export const listMyApplications = async (req, res) => {
  const jobs = await filterRecords('jobs', (job) =>
    job.applications.some((application) =>
      application.workerId === req.user.id
    )
  );
  const applications = (await Promise.all(jobs.flatMap((job) =>
    job.applications
      .filter((application) => application.workerId === req.user.id)
      .map(async (application) => ({
        job: await jobForWorker(job, application),
        application: {
          ...application,
          contactInformation: acceptedStatuses.includes(application.status)
            ? (await findRecord('users', (user) => user.id === req.user.id))?.mobileNumber ||
              application.contactInformation
            : ''
        }
      }))
  ))).sort((first, second) => second.application.appliedAt.localeCompare(first.application.appliedAt));
  return res.json({
    success: true,
    message: 'Your assigned jobs retrieved successfully.',
    data: { count: applications.length, applications }
  });
};

export const withdrawMyApplication = async (req, res) => {
  const updatedJob = await withTransaction(async (session) => {
    const job = await findRecord(
      'jobs',
      (entry) => entry.id === req.params.id,
      { session }
    );
    if (!job) throw notFound('Job not found.');

    const application = job.applications.find((entry) => entry.id === req.params.applicationId);
    if (!application || application.workerId !== req.user.id) throw forbidden();

    const applications = job.applications.filter((entry) => entry.id !== application.id);
    const withdrawnAt = new Date().toISOString();
    const updated = await updateRecord('jobs', job.id, {
      applications,
      status: getJobStatus(job, applications, job.workersRequired),
      updatedAt: withdrawnAt
    }, { session });
    if (!updated) throw notFound('Job not found.');

    await createNotification({
      recipientId: job.farmerId,
      recipientRole: 'farmer',
      farmerId: job.farmerId,
      type: 'application_withdrawn',
      message: `${application.workerName} withdrew their application for ${job.title}.`,
      relatedId: job.id,
      metadata: { jobId: job.id, applicationId: application.id },
      workerName: application.workerName,
      jobId: job.id,
      jobTitle: job.title,
      applicationId: application.id,
      applicationDate: application.appliedAt,
      createdAt: withdrawnAt
    }, { session });
    return updated;
  });

  return res.json({
    success: true,
    message: 'Application deleted successfully.',
    data: {
      job: publicJob(updatedJob, { includeApplications: false, workerId: req.user.id })
    }
  });
};

export const updateMyApplicationTask = async (req, res) => {
  const job = await findJob(req.params.id);
  const application = job.applications.find((entry) => entry.id === req.params.applicationId);
  if (!application || application.workerId !== req.user.id) throw forbidden();
  const status = req.body?.status;
  const allowedNextStatus = application.status === 'Accepted'
    ? 'In Progress'
    : application.status === 'In Progress'
      ? 'Completed'
      : null;
  if (status !== allowedNextStatus) {
    throw new AppError(409, 'Task status can only move from Accepted to In Progress to Completed.');
  }
  const applications = job.applications.map((entry) =>
    entry.id === application.id ? { ...entry, status } : entry
  );
  const updatedAt = new Date().toISOString();
  const updated = await withTransaction(async (session) => {
    const updatedJob = await updateRecord('jobs', job.id, {
      applications,
      status: getJobStatus(job, applications, job.workersRequired),
      updatedAt
    }, { session });
    if (!updatedJob) throw notFound('Job not found.');
    await createNotification({
      recipientId: job.farmerId,
      recipientRole: 'farmer',
      type: 'job_task_updated',
      message: `${application.workerName} marked ${job.title} as ${status.toLowerCase()}.`,
      relatedId: job.id,
      metadata: { jobId: job.id, applicationId: application.id, status },
      createdAt: updatedAt
    }, { session });
    return updatedJob;
  });
  return res.json({
    success: true,
    message: `Task marked ${status.toLowerCase()}.`,
    data: {
      application: applications.find((entry) => entry.id === application.id),
      job: publicJob(updated, { includeApplications: false, workerId: req.user.id })
    }
  });
};

