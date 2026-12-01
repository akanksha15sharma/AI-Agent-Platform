import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_DELETE_CONFIRMATION, accountDeletionError } from '../features/settings/deleteAccountLogic.js';

test('account deletion requires current password, exact confirmation and explicit acknowledgement', () => {
  const values = { currentPassword: 'my-current-password', confirmation: ACCOUNT_DELETE_CONFIRMATION, acknowledged: true };
  assert.equal(accountDeletionError(values), '');
  for (const override of [{ currentPassword: '' }, { currentPassword: '😀'.repeat(19) }, { currentPassword: 'bad\0password' }, { confirmation: 'DELETE' }, { confirmation: 'delete my account' }, { confirmation: ACCOUNT_DELETE_CONFIRMATION + ' ' }, { acknowledged: false }, { acknowledged: 'true' }]) assert.ok(accountDeletionError({ ...values, ...override }));
  assert.equal(accountDeletionError({ ...values, currentPassword: 'legacy' }), '');
});
