import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  avatarData: { type: Buffer, select: false },
  avatarVersion: { type: String, default: null },
  accountWriteVersion: { type: Number, default: 0, select: false },
  authVersion: { type: Number, default: 0, min: 0 },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
  passwordResetRequestedAt: { type: Date, select: false },
}, {
  timestamps: true,
  toJSON: { transform(_doc, value) { delete value.accountWriteVersion; delete value.avatarData; delete value.passwordHash; delete value.authVersion; delete value.passwordResetTokenHash; delete value.passwordResetExpiresAt; delete value.passwordResetRequestedAt; delete value.__v; return value; } },
});

// Never put a TTL index on a User: expiry must not delete the account.
userSchema.index({ passwordResetTokenHash: 1 }, { unique: true, sparse: true });

export function publicUser(user) {
  return { id: user._id.toString(), name: user.name, email: user.email, avatarVersion: user.avatarVersion ?? null };
}

export default mongoose.model('User', userSchema);
