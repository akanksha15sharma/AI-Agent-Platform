import test from 'node:test';
import assert from 'node:assert/strict';
import { readApiResponse } from '../services/apiResponse.js';
import { mergeConversationRename, mergeConversationSnapshot } from '../features/conversations/conversationState.js';

test('API distinguishes empty deletes, valid JSON, malformed success and proxy errors', async () => {
  assert.equal(await readApiResponse(new Response(null, { status: 204 })), null);
  assert.deepEqual(await readApiResponse(new Response('{"id":"saved"}')), { id: 'saved' });
  for (const body of ['<html>proxy</html>', 'null', '42', '"unexpected"']) await assert.rejects(readApiResponse(new Response(body)), /unreadable response/);
  assert.equal(await readApiResponse(new Response('<html>proxy</html>', { status: 502 })), null);
  await assert.rejects(readApiResponse({ status: 200, ok: true, json: async () => { throw new DOMException('Stopped', 'AbortError'); } }), { name: 'AbortError' });
});
test('delayed rename cannot overwrite newer messages, revisions, or activity timestamps', () => {
  const current = { id: 'a', title: 'Original', revision: 2, messages: ['new exchange'], updatedAt: '2026-11-29T12:00:00Z' };
  const renamed = { id: 'a', title: 'Renamed', revision: 1, messages: [], updatedAt: '2026-11-29T11:00:00Z' };
  const result = mergeConversationRename(current, renamed);
  assert.equal(result.title, 'Renamed'); assert.equal(result.revision, 2);
  assert.equal(result.messages, current.messages); assert.equal(result.updatedAt, current.updatedAt);
  assert.equal(current.title, 'Original');
  assert.equal(mergeConversationRename(current, { ...renamed, id: 'another' }), current);
  assert.equal(mergeConversationRename(current, { ...renamed, updatedAt: '2026-11-29T13:00:00Z' }).updatedAt, '2026-11-29T13:00:00Z');
});

test('delayed chat response retains a newer rename and rejects stale transcript revisions', () => {
  const renamed = { id: 'a', title: 'New title', revision: 0, messages: [], updatedAt: '2026-11-29T12:00:00Z' };
  const reply = { id: 'a', title: 'Old title', revision: 1, messages: ['question', 'reply'], updatedAt: '2026-11-29T11:00:00Z' };
  const merged = mergeConversationSnapshot(renamed, reply);
  assert.equal(merged.title, 'New title'); assert.equal(merged.revision, 1);
  assert.equal(merged.messages, reply.messages); assert.equal(merged.updatedAt, renamed.updatedAt);
  assert.equal(mergeConversationSnapshot(merged, renamed), merged);
  assert.equal(mergeConversationSnapshot(merged, { ...reply, id: 'other' }), merged);
  const newer = { ...reply, revision: 2, updatedAt: '2026-11-29T13:00:00Z' };
  assert.equal(mergeConversationSnapshot(merged, newer), newer);
});
