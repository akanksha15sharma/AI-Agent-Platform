import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  eventKey: { type: String, required: true, immutable: true, select: false },
  type: { type: String, enum: ['agent_created', 'workflow_completed', 'execution_failed'], required: true },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 300 },
  resourceType: { type: String, enum: ['agents', 'workflows', 'conversations'], required: true },
  resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  readAt: { type: Date, default: null },
}, { timestamps: true, toJSON: { transform(_doc, value) {
  value.id = value._id.toString();
  value.href = `/${value.resourceType}/${value.resourceId}`;
  delete value._id; delete value.__v; delete value.owner; delete value.eventKey;
  return value;
} } });
schema.index({ owner: 1, eventKey: 1 }, { unique: true });
schema.index({ owner: 1, createdAt: -1, _id: -1 });
schema.index({ owner: 1, readAt: 1 });
export default mongoose.model('Notification', schema);
