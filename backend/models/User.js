import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: { type: String, required: true, minlength: 8, select: false },
    role: {
      type: String,
      enum: ['farmer', 'buyer', 'worker', 'equipmentProvider', 'admin'],
      default: 'buyer',
      index: true,
    },
    phone: { type: String, trim: true, maxlength: 25 },
    address: { type: String, trim: true, maxlength: 250 },
    location: {
      city: { type: String, trim: true, maxlength: 100 },
      state: { type: String, trim: true, maxlength: 100 },
      country: { type: String, trim: true, maxlength: 100 },
    },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    otpHash: { type: String, select: false, default: null },
    otpPurpose: { type: String, enum: ['registration', 'reset', 'phone', null], default: null },
    otpExpiresAt: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0, min: 0 },
    otpLastRequestedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { virtuals: true, transform: hideSecrets } },
);

function hideSecrets(_doc, ret) {
  delete ret.password;
  delete ret.__v;
  return ret;
}

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password') && this.password) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.compareOtp = function compareOtp(candidate) {
  if (!this.otpHash) return false;
  return bcrypt.compare(String(candidate), this.otpHash);
};

export default mongoose.model('User', userSchema);
