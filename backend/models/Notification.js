import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: [
        'registration',
        'security',
        'order',
        'bid',
        'booking',
        'job',
        'payment',
        'announcement',
        'system',
      ],
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    relatedModel: {
      type: String,
      enum: ['produce', 'bid', 'order', 'job', 'equipment', 'user', 'system'],
      default: 'system',
    },
    relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
    readAt: { type: Date, default: null },
    emailSent: { type: Boolean, default: false },
  },
  { timestamps: true },
);

notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);
