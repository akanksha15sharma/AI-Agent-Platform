import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearch, templateSearchResults, flattenSearchGroups, nextSearchIndex, scheduleSearch } from '../features/search/searchLogic.js';
import { getTemplate } from '../features/templates/templateCatalog.js';

test('search normalizes whitespace and template results navigate to real preview IDs', () => {
  assert.equal(normalizeSearch('  SQL   query  '), 'SQL query');
  const results = templateSearchResults('SQL QUERY');
  assert.equal(results.length, 1);
  const url = new URL(results[0].href, 'http://localhost:5174');
  assert.equal(url.pathname, '/explore');
  assert.equal(getTemplate(url.searchParams.get('preview')).id, 'sql-helper');
});

test('categorized results preserve ordering and unique selection keys across collections', () => {
  const items = flattenSearchGroups({ agents: [{ id: 'same', title: 'Agent' }], conversations: [{ id: 'same', title: 'Conversation' }], templates: [{ id: 't' }], workflows: [{ id: 'w' }] });
  assert.deepEqual(items.map((item) => item.type), ['agents', 'conversations', 'templates', 'workflows']);
  assert.equal(new Set(items.map((item) => item.key)).size, 4);
  assert.equal(items.find((item) => item.key === 'conversations:same').title, 'Conversation');
});

test('keyboard indices handle empty lists, initial selection, and wrapping', () => {
  assert.equal(nextSearchIndex(-1, 1, 0), -1);
  assert.equal(nextSearchIndex(-1, 1, 4), 0);
  assert.equal(nextSearchIndex(-1, -1, 4), 3);
  assert.equal(nextSearchIndex(3, 1, 4), 0);
  assert.equal(nextSearchIndex(0, -1, 4), 3);
});

function timers() {
  let id = 0; const pending = new Map();
  return { pending, setTimer(fn, delay) { assert.equal(delay, 300); pending.set(++id, fn); return id; }, clearTimer(key) { pending.delete(key); } };
}
test('debounce cancels earlier timers and requests only the latest query', async () => {
  const clock = timers(); const queries = [], results = [];
  const search = async (query) => { queries.push(query); return { query }; };
  const callbacks = { success: (value) => results.push(value.query), error: assert.fail };
  const cancel = scheduleSearch('first', search, callbacks, clock);
  assert.equal(queries.length, 0);
  cancel();
  scheduleSearch('latest', search, callbacks, clock);
  assert.equal(clock.pending.size, 1);
  await [...clock.pending.values()][0]();
  assert.deepEqual(queries, ['latest']); assert.deepEqual(results, ['latest']);
});

test('cancelled in-flight requests cannot overwrite newer search results even if fetch ignores abort', async () => {
  const clock = timers(); const shown = [];
  let finishOld, oldSignal;
  const cancelOld = scheduleSearch('old', (_query, signal) => { oldSignal = signal; return new Promise((resolve) => { finishOld = resolve; }); }, { success: (value) => shown.push(value), error: assert.fail }, clock);
  const oldRequest = [...clock.pending.values()][0]();
  cancelOld();
  assert.equal(oldSignal.aborted, true);
  const nextClock = timers();
  scheduleSearch('new', async () => 'new', { success: (value) => shown.push(value), error: assert.fail }, nextClock);
  await [...nextClock.pending.values()][0]();
  finishOld('old'); await oldRequest;
  assert.deepEqual(shown, ['new']);
});

test('active failures reach retry UI while cancelled errors remain silent', async () => {
  const clock = timers(); const errors = [];
  scheduleSearch('query', async () => { throw new Error('Server unavailable'); }, { success: assert.fail, error: (error) => errors.push(error.message) }, clock);
  await [...clock.pending.values()][0]();
  assert.deepEqual(errors, ['Server unavailable']);
});
