import mongoose from 'mongoose';
import Agent from '../models/Agent.js';
import Conversation from '../models/Conversation.js';

const DAY_MS = 86400000;
const dayKey = (date) => ({ $dateToString: { date, format: '%Y-%m-%d', timezone: 'UTC' } });
const roleCount = (role) => ({ $size: { $filter: { input: '$messages', as: 'message', cond: { $eq: ['$$message.role', role] } } } });
const event = (prefix, type, occurredAt, agent, message, href, subject = '') => ({
  id: { $concat: [prefix, { $toString: '$_id' }] }, type, occurredAt, agent, message, href, subject,
});
const activityStages = (events, now) => [
  { $project: { events } }, { $unwind: '$events' }, { $replaceRoot: { newRoot: '$events' } },
  { $match: { occurredAt: { $type: 'date', $lte: now } } },
  { $sort: { occurredAt: -1, id: 1 } }, { $limit: 8 },
];

export function buildDashboardPipelines(userId, days, now) {
  // Mongoose does not cast aggregation stages. Never accept an owner from the client.
  const owner = new mongoose.Types.ObjectId(String(userId));
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * DAY_MS);
  const agentHref = { $concat: ['/agents/', { $toString: '$_id' }] };
  const conversationHref = { $concat: ['/conversations/', { $toString: '$_id' }] };
  const agentPipeline = [
    { $match: { owner } },
    { $facet: {
      totals: [{ $group: { _id: null, totalAgents: { $sum: 1 }, activeAgents: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } } } }],
      recentAgents: [
        { $sort: { createdAt: -1, _id: -1 } }, { $limit: 4 },
        { $project: { _id: 0, id: { $toString: '$_id' }, name: 1, description: 1, category: 1, status: 1, createdAt: 1 } },
      ],
      activity: activityStages({ $concatArrays: [
        [event('agent-created:', 'agent', '$createdAt', '$name', 'was created', agentHref)],
        { $cond: [{ $gt: ['$updatedAt', '$createdAt'] }, [event('agent-updated:', 'update', '$updatedAt', '$name', 'was updated', agentHref)], []] },
      ] }, now),
    } },
  ];
  const conversationPipeline = [
    { $match: { owner } },
    // Analytics never needs message text, system instructions, or lease tokens.
    { $project: { agentName: 1, title: 1, createdAt: 1, messages: { $map: {
      input: { $ifNull: ['$messages', []] }, as: 'message',
      in: { role: '$$message.role', createdAt: '$$message.createdAt' },
    } } } },
    { $facet: {
      totals: [{ $group: {
        _id: null, totalConversations: { $sum: 1 }, totalMessages: { $sum: { $size: '$messages' } },
        userMessages: { $sum: roleCount('user') }, assistantMessages: { $sum: roleCount('assistant') },
      } }],
      dailyConversations: [
        { $match: { createdAt: { $gte: start, $lte: now } } },
        { $group: { _id: dayKey('$createdAt'), conversations: { $sum: 1 } } },
      ],
      dailyMessages: [
        { $unwind: '$messages' }, { $match: { 'messages.createdAt': { $gte: start, $lte: now } } },
        { $group: {
          _id: dayKey('$messages.createdAt'),
          userMessages: { $sum: { $cond: [{ $eq: ['$messages.role', 'user'] }, 1, 0] } },
          assistantMessages: { $sum: { $cond: [{ $eq: ['$messages.role', 'assistant'] }, 1, 0] } },
        } },
      ],
      activity: [
        { $project: { agentName: 1, title: 1, createdAt: 1, latestReplyAt: { $max: { $map: {
          input: { $filter: { input: '$messages', as: 'message', cond: { $eq: ['$$message.role', 'assistant'] } } },
          as: 'message', in: '$$message.createdAt',
        } } } } },
        ...activityStages([
          event('conversation-created:', 'conversation', '$createdAt', '$agentName', 'started a conversation', conversationHref, '$title'),
          event('conversation-reply:', 'reply', '$latestReplyAt', '$agentName', 'saved an AI reply', conversationHref, '$title'),
        ], now),
      ],
    } },
  ];
  return { agentPipeline, conversationPipeline, start };
}

export function assembleDashboard(agentResult, conversationResult, { start, days, now }) {
  const agents = agentResult[0] || {};
  const conversations = conversationResult[0] || {};
  const agentTotals = agents.totals?.[0] || {};
  const conversationTotals = conversations.totals?.[0] || {};
  const messageDays = new Map((conversations.dailyMessages || []).map((row) => [row._id, row]));
  const conversationDays = new Map((conversations.dailyConversations || []).map((row) => [row._id, row]));
  const usage = Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * DAY_MS).toISOString().slice(0, 10);
    const sent = messageDays.get(date)?.userMessages || 0;
    const replies = messageDays.get(date)?.assistantMessages || 0;
    return { date, userMessages: sent, assistantMessages: replies, totalMessages: sent + replies, conversations: conversationDays.get(date)?.conversations || 0 };
  });
  return {
    generatedAt: now.toISOString(), period: { days, timezone: 'UTC', start: start.toISOString(), end: now.toISOString() },
    stats: {
      totalAgents: agentTotals.totalAgents || 0, activeAgents: agentTotals.activeAgents || 0,
      totalConversations: conversationTotals.totalConversations || 0, totalMessages: conversationTotals.totalMessages || 0,
      userMessages: conversationTotals.userMessages || 0, assistantMessages: conversationTotals.assistantMessages || 0,
    },
    recentAgents: agents.recentAgents || [],
    recentActivity: [...(agents.activity || []), ...(conversations.activity || [])]
      .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt) || a.id.localeCompare(b.id)).slice(0, 8),
    usage,
  };
}

export async function getDashboard(userId, days = 14, now = new Date()) {
  const { agentPipeline, conversationPipeline, start } = buildDashboardPipelines(userId, days, now);
  const [agents, conversations] = await Promise.all([
    Agent.aggregate(agentPipeline).option({ maxTimeMS: 10000 }).exec(),
    Conversation.aggregate(conversationPipeline).option({ maxTimeMS: 10000 }).exec(),
  ]);
  return assembleDashboard(agents, conversations, { start, days, now });
}
