import mongoose from 'mongoose';

const equipmentSchema = new mongoose.Schema(
  {
    provider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    type: { type: String, trim: true, maxlength: 80 },
    brand: { type: String, trim: true, maxlength: 80 },
    model: { type: String, trim: true, maxlength: 80 },
    condition: { type: String, enum: ['new', 'used', 'excellent'], default: 'used' },
    description: { type: String, trim: true, maxlength: 2000 },
    location: {
      city: { type: String, required: true, trim: true, maxlength: 100 },
      state: { type: String, required: true, trim: true, maxlength: 100 },
      country: { type: String, default: 'India', trim: true, maxlength: 100 },
    },
    hourlyRate: { type: Number, min: 0, default: 0 },
    dailyRate: { type: Number, min: 0, default: 0 },
    weeklyRate: { type: Number, min: 0, default: 0 },
    images: [{ type: String }],
    availabilityStatus: {
      type: String,
      enum: ['available', 'booked', 'maintenance', 'inactive'],
      default: 'available',
      index: true,
    },
    ratingAverage: { type: Number, min: 0, max: 5, default: 0 },
  },
  { timestamps: true },
);

equipmentSchema.index({ category: 1, availabilityStatus: 1, 'location.city': 1 });

export default mongoose.model('Equipment', equipmentSchema);
