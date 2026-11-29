import { newPasswordError } from '../../auth/passwordRecoveryLogic.js';

export function passwordChangeError({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword || currentPassword.includes('\0') || new TextEncoder().encode(currentPassword).length > 72) return 'Enter your current password (at most 72 UTF-8 bytes, without null characters).';
  const error = newPasswordError(newPassword, confirmPassword);
  if (error) return error;
  if (currentPassword === newPassword) return 'Choose a new password different from your current password.';
  return '';
}
