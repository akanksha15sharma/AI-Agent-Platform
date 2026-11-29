import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readTheme, resolveTheme, validTheme, THEME_KEY } from '../theme/themeLogic.js';
import { enqueueToast, mutationFeedback } from '../components/feedback/toastLogic.js';

test('theme preferences validate, resolve system changes, and tolerate unavailable storage', () => {
  assert.equal(validTheme('unexpected'), 'system');
  assert.equal(resolveTheme('system', true), 'dark'); assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light'); assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(readTheme({ getItem(key) { assert.equal(key, THEME_KEY); return 'dark'; } }), 'dark');
  assert.equal(readTheme({ getItem() { throw new Error('Storage disabled'); } }), 'system');
});

test('toast queue deduplicates, bounds visible messages, and keeps text rather than markup', () => {
  let queue = [];
  for (let i = 0; i < 4; i++) queue = enqueueToast(queue, { id: i, type: 'success', message: `Saved ${i}` });
  assert.deepEqual(queue.map((toast) => toast.id), [1, 2, 3]);
  assert.equal(enqueueToast(queue, { id: 9, type: 'success', message: 'Saved 3' }), queue);
  assert.equal(enqueueToast(queue, { message: ' ' }), queue);
  assert.equal(enqueueToast([], { id: 1, type: 'unknown', message: '<b>plain text</b>' })[0].type, 'info');
});

test('mutation feedback avoids background polling and ordinary chat-message spam', () => {
  assert.equal(mutationFeedback('/agents', 'POST'), 'Agent created');
  assert.equal(mutationFeedback('/agents/id', 'PUT'), 'Agent updated');
  assert.equal(mutationFeedback('/workflows/id', 'DELETE'), 'Workflow deleted');
  assert.equal(mutationFeedback('/conversations/id', 'PATCH'), 'Conversation updated');
  assert.equal(mutationFeedback('/notifications/read-all', 'PATCH'), 'Notifications marked as read');
  for (const path of ['/dashboard', '/notifications/unread-count', '/agents']) assert.equal(mutationFeedback(path, 'GET'), null);
  assert.equal(mutationFeedback('/conversations/id/messages', 'POST'), null);
});

function luminance(hex) {
  const colors = hex.slice(1).match(/../g).map((value) => parseInt(value, 16) / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return colors[0] * 0.2126 + colors[1] * 0.7152 + colors[2] * 0.0722;
}
function contrast(a, b) { const first = luminance(a), second = luminance(b); return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05); }
test('light and dark semantic text/control pairs meet contrast targets', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const sections = [css.match(/:root \{([\s\S]*?)\}/)[1], css.match(/:root\[data-theme='dark'\] \{([\s\S]*?)\}/)[1]];
  for (const section of sections) {
    const colors = Object.fromEntries([...section.matchAll(/--ui-([a-z-]+): (#[0-9a-f]{6})/g)].map((match) => [match[1], match[2]]));
    for (const [foreground, background] of [['ink', 'surface'], ['body', 'surface'], ['muted', 'surface'], ['subtle', 'surface-muted'], ['on-accent', 'accent'], ['danger', 'danger-soft'], ['on-danger', 'danger'], ['success', 'success-soft'], ['warning', 'warning-soft'], ['info', 'info-soft']]) assert.ok(contrast(colors[foreground], colors[background]) >= 4.5, `${foreground}/${background} must reach 4.5:1`);
    assert.ok(contrast(colors['line-strong'], colors.surface) >= 3, 'input boundaries must reach 3:1');
    assert.ok(contrast(colors.accent, colors['surface-muted']) >= 3, 'focus rings must reach 3:1');
  }
});
