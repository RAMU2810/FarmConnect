import mongoose from 'mongoose';

const produceSchema = new mongoose.Schema(
  {
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, required: true, trim: true, maxlength: 80, index: true },
    variety: { type: String, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 2000 },
    quantity: { type: Number, required: true, min: 0 },
    availableQuantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, enum: ['kg', 'quintal', 'ton', 'piece', 'crate'] },
    pricePerUnit: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', uppercase: true, minlength: 3, maxlength: 3 },
    location: {
      city: { type: String, required: true, trim: true, maxlength: 100 },
      state: { type: String, required: true, trim: true, maxlength: 100 },
      country: { type: String, default: 'India', trim: true, maxlength: 100 },
    },
    harvestDate: { type: Date },
    images: [{ type: String }],
    status: { type: String, enum: ['active', 'sold', 'inactive'], default: 'active', index: true },
  },
  { timestamps: true },
);

produceSchema.index({ name: 'text', category: 'text', description: 'text' });

export default mongoose.model('Produce', produceSchema);
