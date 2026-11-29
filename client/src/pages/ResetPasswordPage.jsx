import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import PasswordField from '../components/ui/PasswordField';
import { request } from '../services/api';
import { newPasswordError, readResetToken } from '../auth/passwordRecoveryLogic';

export default function ResetPasswordPage() {
  const location = useLocation(), navigate = useNavigate();
  const [token, setToken] = useState(() => readResetToken(location.hash));
  const [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false), [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  // Retain the token in memory only and remove it from the current history entry.
  useEffect(() => { if (location.hash) navigate(location.pathname + location.search, { replace: true }); }, [location.hash, location.pathname, location.search, navigate]);
  async function submit(event) {
    event.preventDefault(); if (pending || !token) return;
    const invalid = newPasswordError(password, confirmation);
    if (invalid) { setError(invalid); return; }
    setPending(true); setError('');
    try {
      await request('/auth/reset-password', { method: 'POST', body: { token, password } });
      setToken(''); setPassword(''); setConfirmation(''); setSuccess(true);
      window.dispatchEvent(new Event('auth:expired'));
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-surface-muted px-4 py-12"><Card className="w-full max-w-md space-y-5 p-6 sm:p-8">
    <h1 className="text-2xl font-semibold">Reset password</h1>
    {success ? <div role="status" className="space-y-3"><p className="text-sm text-success">Password updated. Your previous sessions have ended.</p><Link to="/login" className="font-medium text-accent hover:underline">Sign in with your new password</Link></div> : !token ? <div role="alert" className="space-y-3"><p className="text-sm text-danger">This reset link is missing or invalid. Reopen the link in your email or request a new one.</p><Link to="/forgot-password" className="text-sm font-medium text-accent hover:underline">Request a reset link</Link></div> : <>
      <p className="text-sm text-muted">Choose at least 12 characters and at most 72 UTF-8 bytes. You will sign in again after resetting.</p>
      <form onSubmit={submit} aria-busy={pending} className="space-y-5">
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <PasswordField label="New password" required disabled={pending} minLength={12} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        <PasswordField label="Confirm password" name="confirmPassword" required disabled={pending} minLength={12} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        <Button type="submit" loading={pending} className="w-full">{pending ? 'Updating…' : 'Reset password'}</Button>
      </form>
      <Link to="/forgot-password" className="inline-block text-sm font-medium text-accent hover:underline">Request a new link</Link>
    </>}
  </Card></main>;
}
