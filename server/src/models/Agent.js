import mongoose from 'mongoose';
import { categories, statuses } from '../validation/agent.js';

const schema = new mongoose.Schema({
  // Legacy documents without an owner are retained but excluded from user queries.
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  instructions: { type: String, required: true, trim: true, maxlength: 10000 },
  category: { type: String, enum: categories, required: true },
  status: { type: String, enum: statuses, default: 'draft' },
}, {
  timestamps: true,
  toJSON: { transform(_doc, value) { value.id = value._id.toString(); delete value._id; delete value.__v; return value; } },
});

// Owner equality followed by list/search ordering; indexes also isolate legacy rows.
schema.index({ owner: 1, createdAt: -1, _id: -1 });
schema.index({ owner: 1, updatedAt: -1, _id: -1 });

export default mongoose.model('Agent', schema);
