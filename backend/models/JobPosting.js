import mongoose from 'mongoose';

const jobPostingSchema = new mongoose.Schema(
  {
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    requirements: [{ type: String, trim: true }],
    location: {
      city: { type: String, required: true, trim: true, maxlength: 100 },
      state: { type: String, required: true, trim: true, maxlength: 100 },
      country: { type: String, default: 'India', trim: true, maxlength: 100 },
    },
    budget: { type: Number, min: 0, default: 0 },
    jobType: { type: String, enum: ['daily', 'weekly', 'project'], default: 'daily' },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    status: {
      type: String,
      enum: ['open', 'assigned', 'completed', 'cancelled'],
      default: 'open',
      index: true,
    },
    applicants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);

jobPostingSchema.index({ category: 1, status: 1, startDate: 1 });

export default mongoose.model('JobPosting', jobPostingSchema);
