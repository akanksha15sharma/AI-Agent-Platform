export const ACCOUNT_DELETE_CONFIRMATION = 'DELETE MY ACCOUNT';
export function accountDeletionError({ currentPassword, confirmation, acknowledged }) {
  if (!currentPassword || currentPassword.includes('\0') || new TextEncoder().encode(currentPassword).length > 72) return 'Enter your current password (at most 72 UTF-8 bytes, without null characters).';
  if (confirmation !== ACCOUNT_DELETE_CONFIRMATION || acknowledged !== true) return 'Type DELETE MY ACCOUNT and acknowledge permanent deletion.';
  return '';
}
