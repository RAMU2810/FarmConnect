import JobApplication from '../models/JobApplication.js';
import JobPosting from '../models/JobPosting.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { getPagination, paginated } from '../utils/apiFeatures.js';
import { emitToUser } from '../utils/emitEvent.js';

export const listJobs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { status: { $in: ['open', 'assigned'] } };

  if (req.query.category) filter.category = req.query.category;
  if (req.query.farmer) filter.farmer = req.query.farmer;
  if (req.query.search) {
    const query = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [
      { title: query },
      { category: query },
      { description: query },
      { 'location.city': query },
    ];
  }

  const [items, total] = await Promise.all([
    JobPosting.find(filter).populate('farmer', 'name location').sort({ createdAt: -1 }).skip(skip).limit(limit),
    JobPosting.countDocuments(filter),
  ]);

  res.json({ success: true, data: paginated(items, total, page, limit) });
});

export const getJob = asyncHandler(async (req, res) => {
  const job = await JobPosting.findById(req.params.id).populate('farmer', 'name location').populate('applicants', 'name');
  if (!job) throw new HttpError(404, 'Job posting not found');
  res.json({ success: true, data: { job } });
});

export const createJob = asyncHandler(async (req, res) => {
  const job = await JobPosting.create({
    ...req.body,
    farmer: req.user.id,
    status: 'open',
  });
  res.status(201).json({ success: true, data: { job } });
});

export const updateJob = asyncHandler(async (req, res) => {
  const job = await JobPosting.findById(req.params.id);
  if (!job) throw new HttpError(404, 'Job posting not found');
  if (job.farmer.toString() !== req.user.id && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the job owner can update this posting');
  }

  const allowed = ['title', 'category', 'description', 'requirements', 'location', 'budget', 'jobType', 'startDate', 'endDate', 'status'];
  for (const [key, value] of Object.entries(req.body)) {
    if (allowed.includes(key)) job[key] = value;
  }
  await job.save();
  res.json({ success: true, data: { job } });
});

export const deleteJob = asyncHandler(async (req, res) => {
  const job = await JobPosting.findById(req.params.id);
  if (!job) throw new HttpError(404, 'Job posting not found');
  if (job.farmer.toString() !== req.user.id && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the job owner can cancel this posting');
  }

  job.status = 'cancelled';
  await job.save();
  res.json({ success: true, data: { job } });
});

export const applyToJob = asyncHandler(async (req, res) => {
  const job = await JobPosting.findById(req.params.id);
  if (!job) throw new HttpError(404, 'Job posting not found');
  if (job.status !== 'open' && job.status !== 'assigned') {
    throw new HttpError(409, 'This job is no longer accepting applications');
  }
  if (job.farmer.toString() === req.user.id) {
    throw new HttpError(400, 'You cannot apply to your own job posting');
  }

  const existing = await JobApplication.findOne({ job: job.id, worker: req.user.id });
  if (existing) {
    throw new HttpError(409, 'You have already applied to this job');
  }

  const application = await JobApplication.create({
    job: job.id,
    worker: req.user.id,
    message: req.body.message,
    expectedRate: req.body.expectedRate,
  });

  await JobPosting.updateOne({ _id: job.id }, { $addToSet: { applicants: req.user.id } });
  emitToUser(req, job.farmer, 'job:application', { application });
  res.status(201).json({ success: true, data: { application } });
});

export const listJobApplications = asyncHandler(async (req, res) => {
  const job = await JobPosting.findById(req.params.id);
  if (!job) throw new HttpError(404, 'Job posting not found');
  if (job.farmer.toString() !== req.user.id && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the job owner can view these applications');
  }

  const [items, total] = await Promise.all([
    JobApplication.find({ job: job.id }).populate('worker', 'name email phone location').sort({ createdAt: -1 }),
    JobApplication.countDocuments({ job: job.id }),
  ]);

  res.json({ success: true, data: { items, total } });
});

export const updateApplicationStatus = asyncHandler(async (req, res) => {
  const application = await JobApplication.findById(req.params.id).populate('job');
  if (!application) throw new HttpError(404, 'Application not found');
  if (application.job.farmer.toString() !== req.user.id && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the job owner can update this application');
  }

  const allowed = ['shortlisted', 'accepted', 'rejected', 'completed'];
  const nextStatus = req.body.status;
  if (!allowed.includes(nextStatus)) {
    throw new HttpError(400, 'Unsupported application status');
  }

  const updated = await JobApplication.findByIdAndUpdate(
    application.id,
    { status: nextStatus },
    { new: true, runValidators: true },
  );

  if (nextStatus === 'accepted') {
    await JobPosting.findByIdAndUpdate(application.job.id, { status: 'assigned' });
  }
  if (nextStatus === 'completed') {
    await JobPosting.findByIdAndUpdate(application.job.id, { status: 'completed' });
  }

  emitToUser(req, application.worker, 'job:updated', { application: updated });
  res.json({ success: true, data: { application: updated } });
});

export const listMyApplications = asyncHandler(async (req, res) => {
  const [items, total] = await Promise.all([
    JobApplication.find({ worker: req.user.id }).populate('job', 'title category budget location status').sort({ createdAt: -1 }),
    JobApplication.countDocuments({ worker: req.user.id }),
  ]);

  res.json({ success: true, data: { items, total } });
});

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
