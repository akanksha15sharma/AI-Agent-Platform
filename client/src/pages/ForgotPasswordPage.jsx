import { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { request } from '../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); if (pending) return;
    setPending(true); setError(''); setMessage('');
    try { const result = await request('/auth/forgot-password', { method: 'POST', body: { email } }); setMessage(result.message); }
    catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-surface-muted px-4 py-12"><Card className="w-full max-w-md space-y-5 p-6 sm:p-8">
    <h1 className="text-2xl font-semibold">Forgot password?</h1>
    <p className="text-sm text-muted">Enter your account email to request a password reset link.</p>
    {message ? <p role="status" className="rounded-xl bg-success-soft p-4 text-sm text-success">{message}</p> : <form onSubmit={submit} aria-busy={pending} className="space-y-5">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <FormField label="Email" required><input type="email" name="email" autoComplete="email" maxLength={254} required disabled={pending} value={email} onChange={(event) => setEmail(event.target.value)} className="w-full" /></FormField>
      <Button type="submit" loading={pending} className="w-full">{pending ? 'Requesting…' : 'Send reset link'}</Button>
    </form>}
    <Link to="/login" className="inline-block text-sm font-medium text-accent hover:underline">Back to sign in</Link>
  </Card></main>;
}
