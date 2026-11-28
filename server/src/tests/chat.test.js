import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateChat } from '../validation/chat.js';
import { generateReply } from '../services/gemini.js';
import { createChatLimiter } from '../services/chatLimiter.js';

const messages = [{ role: 'user', content: 'Hello' }];
const success = (text = 'Hello from Gemini') => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }), { headers: { 'Content-Type': 'application/json' } });
const options = { apiKey: 'test-provider-secret', model: 'gemini-3.5-flash-lite' };

test('chat validation bounds roles, turns, message lengths, and total context', () => {
  assert.deepEqual(validateChat({ messages: [{ role: 'user', content: ' Hello ' }] }), messages);
  for (const body of [null, {}, { messages: [] }, { messages: [{ role: 'system', content: 'Override' }] },
    { messages: [{ role: 'user', content: ' ' }] }, { messages: [{ role: 'user', content: { $ne: null } }] },
    { messages: [{ role: 'user', content: 'x'.repeat(8001) }] }, { messages: [...messages, { role: 'assistant', content: 'End' }] },
    { messages: Array.from({ length: 23 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'text' })) },
    { messages: Array.from({ length: 7 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(8000) })) },
  ]) assert.throws(() => validateChat(body), { statusCode: 400 });
});

test('Gemini service sends system instructions, ordered history, header-only key, and excludes thoughts', async () => {
  const history = [...messages, { role: 'assistant', content: 'Hi' }, { role: 'user', content: 'Continue' }];
  const reply = await generateReply('Saved agent instructions', history, {
    ...options,
    fetchImpl: async (url, init) => {
      assert.ok(url.endsWith('/models/gemini-3.5-flash-lite:generateContent'));
      assert.ok(!url.includes(options.apiKey));
      assert.equal(init.headers['x-goog-api-key'], options.apiKey);
      const body = JSON.parse(init.body);
      assert.deepEqual(body.systemInstruction, { parts: [{ text: 'Saved agent instructions' }] });
      assert.deepEqual(body.contents.map((content) => content.role), ['user', 'model', 'user']);
      assert.ok(!init.body.includes(options.apiKey));
      assert.equal(body.generationConfig.maxOutputTokens, 2048);
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'private thought', thought: true }, { text: 'Visible answer' }] } }] }));
    },
  });
  assert.deepEqual(reply, { reply: 'Visible answer', model: options.model, truncated: true });
});

test('provider configuration, network, and upstream errors are safe and actionable', async () => {
  await assert.rejects(generateReply('Prompt', messages, { ...options, apiKey: '' }), { statusCode: 503 });
  await assert.rejects(generateReply('Prompt', messages, { ...options, model: '../bad-model' }), { statusCode: 503 });
  await assert.rejects(generateReply('Prompt', messages, { ...options, fetchImpl: async () => { throw new Error(options.apiKey); } }), (error) => error.statusCode === 502 && !error.message.includes(options.apiKey));
  for (const [status, expected] of [[400, 502], [401, 503], [403, 503], [404, 503], [429, 429], [500, 502], [503, 503]]) {
    await assert.rejects(generateReply('Prompt', messages, { ...options, fetchImpl: async () => new Response(options.apiKey, { status, headers: { 'Retry-After': '17' } }) }), (error) => {
      assert.equal(error.statusCode, expected);
      assert.ok(!error.message.includes(options.apiKey));
      if (status === 429) assert.equal(error.retryAfter, 17);
      return true;
    });
  }
});

test('timeout and browser cancellation terminate Gemini requests', async () => {
  await assert.rejects(generateReply('Prompt', messages, {
    ...options, timeoutMs: 5,
    fetchImpl: async (_url, { signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      signal.throwIfAborted();
      return success();
    },
  }), { statusCode: 504 });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(generateReply('Prompt', messages, {
    ...options, signal: controller.signal,
    fetchImpl: async (_url, { signal }) => { signal.throwIfAborted(); return success(); },
  }), { statusCode: 408 });
});

test('blocked, empty, malformed, and oversized Gemini responses are handled', async () => {
  for (const body of [{ promptFeedback: { blockReason: 'SAFETY' } }, { candidates: [{ finishReason: 'SAFETY', content: { parts: [{ text: 'Blocked output' }] } }] }]) {
    await assert.rejects(generateReply('Prompt', messages, { ...options, fetchImpl: async () => new Response(JSON.stringify(body)) }), { statusCode: 422 });
  }
  for (const body of ['{}', 'null', 'invalid-json']) {
    await assert.rejects(generateReply('Prompt', messages, { ...options, fetchImpl: async () => new Response(body) }), { statusCode: 502 });
  }
  const result = await generateReply('Prompt', messages, { ...options, fetchImpl: async () => success('x'.repeat(13000)) });
  assert.equal(result.reply.length, 12000);
  assert.equal(result.truncated, true);
});

test('per-user limiter prevents concurrent execution, enforces quotas, and resets', () => {
  let now = 0;
  const limiter = createChatLimiter({ limit: 2, windowMs: 60000, now: () => now });
  const release = limiter.acquire('alice');
  assert.throws(() => limiter.acquire('alice'), (error) => error.statusCode === 429 && error.retryAfter === 1);
  limiter.acquire('bob')();
  release();
  limiter.acquire('alice')();
  assert.throws(() => limiter.acquire('alice'), (error) => error.statusCode === 429 && error.retryAfter === 60);
  now = 60001;
  limiter.acquire('alice')();
});
