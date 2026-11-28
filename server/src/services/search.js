import Agent from '../models/Agent.js';
import Conversation from '../models/Conversation.js';
import Workflow from '../models/Workflow.js';
import { HttpError } from '../utils/HttpError.js';

export const SEARCH_LIMIT = 5;
export function validateSearchQuery(value) {
  if (typeof value !== 'string' || value.length > 100) throw new HttpError(400, 'Search must contain 2–100 characters.');
  const query = value.trim().replace(/\s+/g, ' ');
  if (query.length < 2) throw new HttpError(400, 'Search must contain 2–100 characters.');
  return query;
}
export const escapeSearchTerm = (term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function searchFilter(owner, query, fields) {
  return { owner, $and: query.split(' ').map((term) => ({ $or: fields.map((field) => ({ [field]: { $regex: escapeSearchTerm(term), $options: 'i' } })) })) };
}
export async function searchOwnedRecords(owner, query) {
  const definitions = [
    { key: 'agents', model: Agent, fields: ['name', 'description', 'category'], select: '_id name description updatedAt', path: '/agents/', title: 'name', subtitle: 'description' },
    { key: 'conversations', model: Conversation, fields: ['title', 'agentName', 'messages.content'], select: '_id title agentName updatedAt', path: '/conversations/', title: 'title', subtitle: 'agentName' },
    { key: 'workflows', model: Workflow, fields: ['name', 'description'], select: '_id name description updatedAt', path: '/workflows/', title: 'name', subtitle: 'description' },
  ];
  const rows = await Promise.all(definitions.map((definition) => definition.model.find(searchFilter(owner, query, definition.fields))
    .select(definition.select).sort({ updatedAt: -1, _id: -1 }).limit(SEARCH_LIMIT + 1).maxTimeMS(3000).lean().exec()));
  const groups = {}, hasMore = {};
  definitions.forEach((definition, index) => {
    groups[definition.key] = rows[index].slice(0, SEARCH_LIMIT).map((row) => ({
      id: String(row._id), title: row[definition.title], subtitle: row[definition.subtitle] || '', href: definition.path + row._id,
    }));
    hasMore[definition.key] = rows[index].length > SEARCH_LIMIT;
  });
  return { query, groups, hasMore, limit: SEARCH_LIMIT };
}
