export function readResetToken(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#')) return '';
  const values = new URLSearchParams(hash.slice(1)).getAll('token');
  return values.length === 1 && /^[a-f0-9]{64}$/.test(values[0]) ? values[0] : '';
}
export function newPasswordError(password, confirmation) {
  if (password.length < 12 || password.includes('\0') || new TextEncoder().encode(password).length > 72) return 'Use at least 12 characters and at most 72 UTF-8 bytes, without null characters.';
  if (password !== confirmation) return 'Passwords must match.';
  return '';
}
