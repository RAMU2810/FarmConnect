import mongoose from 'mongoose';

const jobApplicationSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'JobPosting', required: true, index: true },
    worker: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    message: { type: String, trim: true, maxlength: 600 },
    status: {
      type: String,
      enum: ['applied', 'shortlisted', 'accepted', 'rejected', 'completed'],
      default: 'applied',
      index: true,
    },
    expectedRate: { type: Number, min: 0 },
  },
  { timestamps: true },
);

jobApplicationSchema.index({ job: 1, worker: 1 }, { unique: true });

export default mongoose.model('JobApplication', jobApplicationSchema);
