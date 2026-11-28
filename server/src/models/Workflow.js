import mongoose from 'mongoose';

const stepSchema = new mongoose.Schema({
  id: { type: String, required: true },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', required: true },
}, { _id: false });
const connectionSchema = new mongoose.Schema({ from: { type: String, required: true }, to: { type: String, required: true } }, { _id: false });
const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 1000 },
  steps: { type: [stepSchema], default: [], validate: (value) => value.length <= 8 },
  connections: { type: [connectionSchema], default: [], validate: (value) => value.length <= 7 },
  revision: { type: Number, default: 0, min: 0 },
}, { timestamps: true, toJSON: { transform(_doc, value) { value.id = value._id.toString(); delete value._id; delete value.__v; return value; } } });
schema.index({ owner: 1, updatedAt: -1 });
export default mongoose.model('Workflow', schema);
