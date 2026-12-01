import PasswordField from '../components/ui/PasswordField';
import ThemeToggle from '../components/ui/ThemeToggle';
import LoadingState from '../components/ui/LoadingState';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';

export default function AuthPage({ register = false }) {
  const { user, loading, error: sessionError, authenticate, restore } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const from = location.state?.from;
  const destination = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !['/login', '/register'].includes(from) ? from : '/';
  if (loading) return <div className="mx-auto max-w-md p-6"><LoadingState label="Checking your session" count={1} /></div>;
  if (user) return <Navigate to={destination} replace />;
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setError('');
    if (new TextEncoder().encode(values.password).length > 72) { setError('Password must be at most 72 UTF-8 bytes.'); return; }
    setPending(true);
    try { await authenticate(register ? 'register' : 'login', values); }
    catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  const inputClass = 'mt-2 w-full rounded-lg border border-line-strong px-3 py-2 focus:outline-accent';
  return <main className="flex min-h-screen items-center justify-center bg-surface-muted px-4 py-12"><div className="fixed right-4 top-4"><ThemeToggle /></div><Card className="w-full max-w-md p-6 sm:p-8">
    <p className="mb-2 text-sm font-medium text-accent">AI Agent Platform</p>
    <h1 className="mb-6 text-2xl font-semibold">{register ? 'Create your account' : 'Sign in'}</h1>
    {!register && location.state?.passwordChanged && <p role="status" className="mb-4 rounded-xl bg-success-soft p-4 text-sm text-success">Password updated. Your previous sessions have ended. Sign in with your new password.</p>}
    {!register && location.state?.passwordChangeExpired && <p role="alert" className="mb-4 text-sm text-danger">Your session has ended. Sign in again before changing your password.</p>}
    {register && location.state?.accountDeleted && <p role="status" className="mb-4 rounded-xl bg-success-soft p-4 text-sm text-success">Your account and associated data have been deleted. You can create a new account below.</p>}
    {!register && location.state?.accountDeletionExpired && <p role="alert" className="mb-4 text-sm text-danger">Your session or credentials changed. Sign in again before deleting your account.</p>}
    {sessionError && <div role="alert" className="mb-4 text-danger"><p>{sessionError}</p><Button variant="ghost" onClick={restore}>Retry session check</Button></div>}
    <form onSubmit={submit} aria-busy={pending} className="space-y-5">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <fieldset disabled={pending} className="space-y-5">
        {register && <label className="block text-sm font-medium">Name<input required maxLength={100} autoComplete="name" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} className={inputClass} /></label>}
        <label className="block text-sm font-medium">Email<input type="email" required maxLength={254} autoComplete="username" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} className={inputClass} /></label>
        <PasswordField required disabled={pending} minLength={register ? 12 : 1} autoComplete={register ? 'new-password' : 'current-password'} value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} />
        {register && <p className="text-xs text-muted">Use at least 12 characters and at most 72 UTF-8 bytes.</p>}
      </fieldset>
      <Button type="submit" loading={pending} className="w-full">{pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</Button>
    </form>
    {!register && <p className="mt-4 text-sm"><Link to="/forgot-password" className="font-medium text-accent hover:underline">Forgot password?</Link></p>}
    <p className="mt-5 text-sm text-muted">{register ? 'Already have an account? ' : 'New here? '}<Link to={register ? '/login' : '/register'} state={location.state} className="font-medium text-accent">{register ? 'Sign in' : 'Create an account'}</Link></p>
  </Card></main>;
}
