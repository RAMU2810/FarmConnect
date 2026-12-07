import mongoose from 'mongoose';

const equipmentBookingSchema = new mongoose.Schema(
  {
    equipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Equipment', required: true, index: true },
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    rentalUnit: { type: String, enum: ['hourly', 'daily', 'weekly'], default: 'daily' },
    totalPrice: { type: Number, min: 0, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'active', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

equipmentBookingSchema.index({ equipment: 1, startDate: 1, endDate: 1, status: 1 });

export default mongoose.model('EquipmentBooking', equipmentBookingSchema);
