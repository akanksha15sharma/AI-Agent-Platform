import mongoose from 'mongoose';

export const MAX_CONVERSATION_MESSAGES = 200;
const messageSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true, maxlength: 12000 },
  requestId: { type: String, required: true },
  model: String,
  truncated: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  agent: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', required: true, immutable: true },
  agentName: { type: String, required: true, maxlength: 100 },
  title: { type: String, required: true, trim: true, maxlength: 100, default: 'New conversation' },
  messages: { type: [messageSchema], default: [], validate: (value) => value.length <= MAX_CONVERSATION_MESSAGES },
  revision: { type: Number, default: 0, min: 0 },
  lastMessage: { type: String, default: '', maxlength: 160 },
  // A short lease prevents two API instances from generating the same next turn.
  leaseToken: { type: String, default: null, select: false },
  leaseUntil: { type: Date, default: () => new Date(0) },
}, {
  timestamps: true,
  toJSON: { transform(_doc, value) {
    value.id = value._id.toString();
    value.busy = Boolean(value.leaseUntil && new Date(value.leaseUntil) > new Date());
    delete value._id; delete value.__v; delete value.leaseToken; delete value.leaseUntil;
    return value;
  } },
});
schema.index({ owner: 1, updatedAt: -1, _id: -1 });
schema.index({ owner: 1, agent: 1, updatedAt: -1, _id: -1 });
export default mongoose.model('Conversation', schema);
