import test from 'node:test';
import assert from 'node:assert/strict';
import { newPasswordError, readResetToken } from '../auth/passwordRecoveryLogic.js';

test('reset links accept one well-formed fragment token and reject ambiguous/untrusted input', () => {
  const token = 'a'.repeat(64);
  assert.equal(readResetToken('#token=' + token), token);
  for (const value of ['', '#token=short', '#token=' + token + '&token=' + token, '?token=' + token, '#token=' + 'x'.repeat(64)]) assert.equal(readResetToken(value), '');
});
test('new password validation handles confirmation, character minimum, nulls and bcrypt UTF-8 limit', () => {
  const password = 'a-strong-new-password';
  assert.equal(newPasswordError(password, password), '');
  assert.match(newPasswordError(password, 'different'), /match/);
  for (const value of ['short', '😀'.repeat(19), 'a\0long-enough-password']) assert.ok(newPasswordError(value, value));
  assert.equal(newPasswordError('a'.repeat(72), 'a'.repeat(72)), '');
});
