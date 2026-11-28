import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unreadBadge, unreadLabel, validUnreadCount, startNotificationPolling } from '../features/notifications/notificationLogic.js';

test('unread badges show real positive counts and cap visual text without losing the accessible count', () => {
  assert.equal(unreadBadge(null), ''); assert.equal(unreadBadge(0), '');
  assert.equal(unreadBadge(4), '4'); assert.equal(unreadBadge(120), '99+');
  assert.equal(unreadLabel(120), 'Notifications, 120 unread');
  assert.match(unreadLabel(null), /unavailable/);
  for (const value of [-1, NaN, '3', null, 1.5]) assert.equal(validUnreadCount(value), false);
  assert.equal(validUnreadCount(0), true);
});

test('notification polling refreshes on mount, visible intervals, focus, and change events, then cleans up', () => {
  const win = new EventTarget(), doc = new EventTarget(); doc.visibilityState = 'visible';
  let interval, stopped = false, refreshes = 0, changes = 0;
  const stop = startNotificationPolling({ refresh: () => refreshes++, onChange: () => changes++ }, {
    win, doc, setTimer(fn, delay) { assert.equal(delay, 30000); interval = fn; return 7; }, clearTimer(id) { assert.equal(id, 7); stopped = true; },
  });
  assert.equal(refreshes, 1);
  interval(); assert.equal(refreshes, 2);
  doc.visibilityState = 'hidden'; interval(); win.dispatchEvent(new Event('focus')); assert.equal(refreshes, 2);
  doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); assert.equal(refreshes, 3);
  win.dispatchEvent(new Event('notifications:changed')); assert.equal(changes, 1);
  stop(); assert.equal(stopped, true);
  win.dispatchEvent(new Event('focus')); doc.dispatchEvent(new Event('visibilitychange')); win.dispatchEvent(new Event('notifications:changed'));
  assert.equal(refreshes, 3); assert.equal(changes, 1);
});

test('inbox polling can skip the redundant initial refresh', () => {
  const win = new EventTarget(), doc = new EventTarget(); doc.visibilityState = 'visible';
  let calls = 0;
  const stop = startNotificationPolling({ refresh: () => calls++, initial: false }, { win, doc, setTimer: () => 1, clearTimer: () => {} });
  assert.equal(calls, 0); win.dispatchEvent(new Event('focus')); assert.equal(calls, 1); stop();
});
