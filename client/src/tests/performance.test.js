import test from 'node:test';
import assert from 'node:assert/strict';
import { singleFlight } from '../services/singleFlight.js';

test('overlapping refreshes share one request; settled results are never cached', async () => {
  let calls = 0, finish;
  const refresh = singleFlight(() => { calls++; return new Promise((resolve) => { finish = resolve; }); });
  const first = refresh(); const second = refresh();
  await Promise.resolve();
  assert.equal(calls, 1); assert.equal(first, second);
  finish(3); assert.equal(await second, 3);
  const next = refresh(); await Promise.resolve(); assert.equal(calls, 2);
  finish(4); assert.equal(await next, 4);
});
test('failed refresh releases pending work for retry', async () => {
  let calls = 0;
  const refresh = singleFlight(async () => { if (++calls === 1) throw new Error('offline'); return 2; });
  await assert.rejects(refresh(), /offline/);
  assert.equal(await refresh(), 2);
});
test('cancelled lifecycle can restart and old settlement cannot release newer work', async () => {
  const finishes = [];
  const refresh = singleFlight(() => new Promise((resolve) => finishes.push(resolve)));
  const old = refresh(); await Promise.resolve(); refresh.clear();
  const current = refresh(); await Promise.resolve();
  finishes[0](); await old;
  assert.equal(refresh(), current);
  finishes[1](); await current;
});
