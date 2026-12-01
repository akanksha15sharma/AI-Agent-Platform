import { HttpError } from '../utils/HttpError.js';
import { validatePassword } from './auth.js';

export const ACCOUNT_DELETE_CONFIRMATION = 'DELETE MY ACCOUNT';
export function validateAccountDeletion(body, authenticatedId) {
  const password = validatePassword(body?.currentPassword);
  if (body?.confirmation !== ACCOUNT_DELETE_CONFIRMATION || body?.acknowledged !== true) throw new HttpError(400, 'Type DELETE MY ACCOUNT and acknowledge permanent deletion.');
  if (body.expectedUserId !== String(authenticatedId)) throw new HttpError(409, 'Your signed-in account changed. Reload Settings before deleting your account.');
  return password;
}
