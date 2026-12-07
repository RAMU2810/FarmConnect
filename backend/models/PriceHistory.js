import mongoose from 'mongoose';

const priceHistorySchema = new mongoose.Schema(
  {
    produceName: { type: String, required: true, trim: true, maxlength: 100, index: true },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    market: { type: String, trim: true, maxlength: 120 },
    location: {
      city: { type: String, trim: true, maxlength: 100 },
      state: { type: String, trim: true, maxlength: 100 },
      country: { type: String, trim: true, maxlength: 100 },
    },
    price: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, enum: ['kg', 'quintal', 'ton', 'piece', 'crate'] },
    currency: { type: String, default: 'INR', uppercase: true, minlength: 3, maxlength: 3 },
    recordedAt: { type: Date, required: true, default: Date.now, index: true },
    source: { type: String, trim: true, maxlength: 120 },
  },
  { timestamps: true },
);

priceHistorySchema.index({ category: 1, recordedAt: -1 });
export default mongoose.model('PriceHistory', priceHistorySchema);
