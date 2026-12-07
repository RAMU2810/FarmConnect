import mongoose from 'mongoose';

const workerProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    skills: [{ type: String, trim: true }],
    experienceYears: { type: Number, min: 0, default: 0 },
    experienceSummary: { type: String, trim: true, maxlength: 1200 },
    availability: {
      type: String,
      enum: ['full-time', 'part-time', 'weekends', 'seasonal'],
      default: 'full-time',
    },
    location: {
      city: { type: String, trim: true, maxlength: 100 },
      state: { type: String, trim: true, maxlength: 100 },
      country: { type: String, trim: true, maxlength: 100, default: 'India' },
    },
    hourlyRate: { type: Number, min: 0, default: 0 },
    certifications: [{ type: String, trim: true }],
    status: {
      type: String,
      enum: ['active', 'busy', 'offline'],
      default: 'active',
      index: true,
    },
    ratingAverage: { type: Number, min: 0, max: 5, default: 0 },
    completedJobs: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true },
);

workerProfileSchema.index({ 'location.city': 1, 'location.state': 1, status: 1 });

export default mongoose.model('WorkerProfile', workerProfileSchema);
