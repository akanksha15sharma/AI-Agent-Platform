import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import PasswordField from '../../components/ui/PasswordField';
import { request } from '../../services/api';
import { passwordChangeError } from './passwordChangeLogic';

const empty = { currentPassword: '', newPassword: '', confirmPassword: '' };
export default function ChangePasswordForm() {
  const navigate = useNavigate();
  const [values, setValues] = useState(empty);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); if (pending) return;
    const invalid = passwordChangeError(values);
    if (invalid) { setError(invalid); return; }
    setPending(true); setError('');
    try {
      await request('/auth/change-password', { method: 'POST', body: values });
      setValues(empty);
      window.dispatchEvent(new Event('auth:expired'));
      navigate('/login', { replace: true, state: { passwordChanged: true } });
    } catch (err) {
      if (err.status === 401 || err.status === 409) {
        setValues(empty); window.dispatchEvent(new Event('auth:expired'));
        navigate('/login', { replace: true, state: { passwordChangeExpired: true } });
      } else setError(err.message);
    } finally { setPending(false); }
  }
  return <Card className="max-w-3xl space-y-4 p-5 sm:p-6">
    <h2 className="text-lg font-semibold">Change password</h2>
    <p className="text-sm text-muted">Use at least 12 characters and at most 72 UTF-8 bytes. All previous sessions, including this one, will end. Sign in again after updating.</p>
    <form onSubmit={submit} aria-busy={pending} className="space-y-5">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <fieldset disabled={pending} className="space-y-5">
        {[['currentPassword', 'Current password', 'current-password'], ['newPassword', 'New password', 'new-password'], ['confirmPassword', 'Confirm password', 'new-password']].map(([name, label, autoComplete]) => <PasswordField key={name} name={name} label={label} required minLength={name === 'currentPassword' ? 1 : 12} autoComplete={autoComplete} disabled={pending} value={values[name]} onChange={(event) => setValues((old) => ({ ...old, [name]: event.target.value }))} />)}
      </fieldset>
      <Button type="submit" loading={pending}>{pending ? 'Updating password…' : 'Update password'}</Button>
    </form>
  </Card>;
}
