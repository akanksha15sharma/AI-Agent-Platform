import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Agent from '../models/Agent.js';
import Conversation from '../models/Conversation.js';
import { assembleDashboard, buildDashboardPipelines } from '../services/dashboard.js';
import { mockDatabase, request, credentials, cookieFrom } from './helpers.js';

const userId = new mongoose.Types.ObjectId();
const now = new Date('2026-01-02T00:15:00.000Z');

function stubAggregates(t, fixtures = new Map(), fail = false) {
  const calls = [];
  for (const [model, collection] of [[Agent, 'agents'], [Conversation, 'conversations']]) {
    const original = model.aggregate;
    model.aggregate = (pipeline) => {
      // Mimic only the DB boundary, and fail tests if tenant scoping is removed.
      const owner = pipeline[0]?.$match?.owner;
      assert.ok(owner instanceof mongoose.Types.ObjectId, 'Aggregation must begin with a typed owner match');
      calls.push({ collection, owner: String(owner), pipeline });
      return {
        option(options) { assert.equal(options.maxTimeMS, 10000); return this; },
        async exec() {
          if (fail) throw new Error('private-database-details');
          return fixtures.get(String(owner))?.[collection] || [{ totals: [], activity: [], recentAgents: [], dailyMessages: [], dailyConversations: [] }];
        },
      };
    };
    t.after(() => { model.aggregate = original; });
  }
  return calls;
}

function fixtures() {
  return {
    agents: [{ totals: [{ _id: null, totalAgents: 3, activeAgents: 1 }], recentAgents: [{ id: 'agent-id', name: 'Owned agent', status: 'active', category: 'support' }], activity: [
      { id: 'agent-created:a', type: 'agent', occurredAt: new Date('2026-01-01T10:00:00Z'), agent: 'Owned agent', message: 'was created', href: '/agents/a' },
    ] }],
    conversations: [{ totals: [{ _id: null, totalConversations: 2, totalMessages: 6, userMessages: 3, assistantMessages: 3 }],
      dailyMessages: [{ _id: '2026-01-01', userMessages: 2, assistantMessages: 2 }, { _id: '2026-01-02', userMessages: 1, assistantMessages: 1 }],
      dailyConversations: [{ _id: '2026-01-01', conversations: 2 }], activity: [
        { id: 'conversation-reply:c', type: 'reply', occurredAt: new Date('2026-01-02T00:10:00Z'), agent: 'Owned agent', message: 'saved an AI reply', href: '/conversations/c' },
      ],
    }],
  };
}

test('empty dashboard returns real zero totals and a complete zero-filled UTC series', () => {
  const { start } = buildDashboardPipelines(userId, 7, now);
  const data = assembleDashboard([], [], { start, days: 7, now });
  assert.deepEqual(data.stats, { totalAgents: 0, activeAgents: 0, totalConversations: 0, totalMessages: 0, userMessages: 0, assistantMessages: 0 });
  assert.equal(data.usage.length, 7);
  assert.equal(data.usage[0].date, '2025-12-27');
  assert.equal(data.usage[6].date, '2026-01-02');
  assert.ok(data.usage.every((point) => point.totalMessages === 0 && point.conversations === 0));
  assert.deepEqual(data.recentActivity, []);
  assert.deepEqual(data.recentAgents, []);
});

test('dashboard combines lifetime totals, zero-filled chart dates, and sorted recent activity', () => {
  const fixture = fixtures();
  const { start } = buildDashboardPipelines(userId, 7, now);
  const data = assembleDashboard(fixture.agents, fixture.conversations, { start, days: 7, now });
  assert.equal(data.stats.totalAgents, 3);
  assert.equal(data.stats.totalConversations, 2);
  assert.equal(data.stats.totalMessages, 6);
  assert.equal(data.stats.userMessages + data.stats.assistantMessages, data.stats.totalMessages);
  assert.deepEqual(data.usage.find((point) => point.date === '2026-01-01'), { date: '2026-01-01', userMessages: 2, assistantMessages: 2, totalMessages: 4, conversations: 2 });
  assert.equal(data.usage[0].totalMessages, 0);
  assert.equal(data.recentActivity[0].type, 'reply');
  assert.equal(data.recentAgents[0].name, 'Owned agent');
  assert.equal(data.period.timezone, 'UTC');
  // Lifetime inventory includes records outside the selected chart window.
  assert.equal(assembleDashboard(fixture.agents, fixture.conversations, { start: new Date('2025-12-01T00:00:00Z'), days: 7, now }).usage.reduce((sum, row) => sum + row.totalMessages, 0), 0);
});

test('recent activity is globally sorted and bounded across both collections', () => {
  const rows = Array.from({ length: 16 }, (_, i) => ({ id: String(i).padStart(2, '0'), occurredAt: new Date(now.getTime() - i * 1000) }));
  const result = assembleDashboard([{ activity: rows.filter((_, i) => i % 2 === 0) }], [{ activity: rows.filter((_, i) => i % 2) }], { start: now, days: 1, now });
  assert.deepEqual(result.recentActivity.map((item) => item.id), ['00', '01', '02', '03', '04', '05', '06', '07']);
});

test('aggregation scopes ObjectIds, excludes sensitive fields, and buckets message timestamps in UTC', () => {
  const { agentPipeline, conversationPipeline, start } = buildDashboardPipelines(String(userId), 14, now);
  assert.ok(agentPipeline[0].$match.owner.equals(userId));
  assert.ok(conversationPipeline[0].$match.owner.equals(userId));
  const projected = JSON.stringify(conversationPipeline[1]);
  assert.ok(!projected.includes('content'));
  assert.ok(!projected.includes('leaseToken'));
  const recent = agentPipeline[1].$facet.recentAgents.at(-1).$project;
  assert.equal(recent.instructions, undefined);
  const daily = conversationPipeline[2].$facet.dailyMessages;
  assert.deepEqual(daily[0], { $unwind: '$messages' });
  assert.equal(daily[1].$match['messages.createdAt'].$gte.getTime(), start.getTime());
  assert.equal(daily[2].$group._id.$dateToString.timezone, 'UTC');
  assert.equal(daily[2].$group._id.$dateToString.date, '$messages.createdAt');
  assert.equal(start.toISOString(), '2025-12-20T00:00:00.000Z');
});

test('date ranges include leap days and calendar boundaries without local-time drift', () => {
  const date = new Date('2024-03-01T00:05:00Z');
  const { start } = buildDashboardPipelines(userId, 7, date);
  const data = assembleDashboard([], [], { start, days: 7, now: date });
  assert.equal(data.usage[0].date, '2024-02-24');
  assert.equal(data.usage[5].date, '2024-02-29');
  assert.equal(data.usage[6].date, '2024-03-01');
});

test('dashboard endpoint requires authentication and ignores client-supplied owner filters', async (t) => {
  mockDatabase(t);
  const alice = await request('/auth/register', { method: 'POST', body: credentials });
  const bob = await request('/auth/register', { method: 'POST', body: { ...credentials, email: 'bob@example.com' } });
  const fixture = fixtures();
  const calls = stubAggregates(t, new Map([[alice.body.user.id, fixture]]));
  assert.equal((await request('/dashboard')).status, 401);
  assert.equal(calls.length, 0);
  const response = await request(`/dashboard?days=7&owner=${bob.body.user.id}&userId=${bob.body.user.id}`, { cookie: cookieFrom(alice) });
  assert.equal(response.status, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.body.stats.totalMessages, 6);
  assert.ok(calls.every((call) => call.owner === alice.body.user.id));
  const bobsData = await request('/dashboard?days=30', { cookie: cookieFrom(bob) });
  assert.equal(bobsData.body.stats.totalMessages, 0);
  assert.equal(bobsData.body.recentAgents.length, 0);
  assert.equal(bobsData.body.recentActivity.length, 0);
  assert.equal(bobsData.body.usage.length, 30);
  assert.ok(calls.slice(-2).every((call) => call.owner === bob.body.user.id));
});

test('dashboard validates periods and returns database failures rather than misleading zeros', async (t) => {
  mockDatabase(t);
  const registration = await request('/auth/register', { method: 'POST', body: credentials });
  const cookie = cookieFrom(registration);
  const calls = stubAggregates(t, new Map(), true);
  for (const days of ['0', '-1', '8', '365', 'NaN', '7%20']) assert.equal((await request(`/dashboard?days=${days}`, { cookie })).status, 400);
  assert.equal(calls.length, 0);
  const failed = await request('/dashboard', { cookie });
  assert.equal(failed.status, 500);
  assert.ok(!failed.body.message.includes('private-database-details'));
  assert.equal(failed.body.stats, undefined);
  mongoose.connection.readyState = 0;
  assert.equal((await request('/dashboard', { cookie })).status, 503);
});
