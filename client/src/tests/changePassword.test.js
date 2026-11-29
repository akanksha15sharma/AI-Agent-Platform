import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordChangeError } from '../features/settings/passwordChangeLogic.js';

const values = { currentPassword: 'my-current-password', newPassword: 'my-new-valid-password', confirmPassword: 'my-new-valid-password' };
test('settings password validation handles current password, confirmation and credential policy', () => {
  assert.equal(passwordChangeError(values), '');
  assert.ok(passwordChangeError({ ...values, currentPassword: '' }));
  assert.ok(passwordChangeError({ ...values, currentPassword: '😀'.repeat(19) }));
  assert.ok(passwordChangeError({ ...values, currentPassword: 'bad\0current-password' }));
  assert.match(passwordChangeError({ ...values, confirmPassword: 'not-matching' }), /match/);
  assert.ok(passwordChangeError({ ...values, newPassword: 'short', confirmPassword: 'short' }));
  assert.ok(passwordChangeError({ ...values, newPassword: '😀'.repeat(19), confirmPassword: '😀'.repeat(19) }));
  assert.match(passwordChangeError({ ...values, newPassword: values.currentPassword, confirmPassword: values.currentPassword }), /different/);
  assert.equal(passwordChangeError({ ...values, currentPassword: 'legacy' }), '');
});
