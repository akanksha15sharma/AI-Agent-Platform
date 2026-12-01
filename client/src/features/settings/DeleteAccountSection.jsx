import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Dialog from '../../components/ui/Dialog';
import PasswordField from '../../components/ui/PasswordField';
import FormField from '../../components/ui/FormField';
import { request } from '../../services/api';
import { ACCOUNT_DELETE_CONFIRMATION, accountDeletionError } from './deleteAccountLogic';

export function DeleteAccountDialog({ onClose, userId }) {
  const navigate = useNavigate(), cancelRef = useRef(null), inFlight = useRef(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  const ready = currentPassword && confirmation === ACCOUNT_DELETE_CONFIRMATION && acknowledged;
  async function remove(event) {
    event.preventDefault(); if (inFlight.current) return;
    const values = { currentPassword, confirmation, acknowledged, expectedUserId: userId };
    const invalid = accountDeletionError(values); if (invalid) { setError(invalid); return; }
    inFlight.current = true; setPending(true); setError('');
    try {
      await request('/auth/account', { method: 'DELETE', body: values });
      setCurrentPassword(''); setConfirmation(''); setAcknowledged(false);
      window.dispatchEvent(new Event('auth:expired'));
      navigate('/register', { replace: true, state: { accountDeleted: true } });
    } catch (err) {
      if (err.status === 401 || err.status === 409) {
        setCurrentPassword(''); window.dispatchEvent(new Event('auth:expired'));
        navigate('/login', { replace: true, state: { accountDeletionExpired: true } });
      } else setError(err.message);
    } finally { inFlight.current = false; setPending(false); }
  }
  return <Dialog open title="Permanently delete account?" description="This cannot be undone. Your account, profile picture, agents, conversations and messages, workflows, notifications and sessions will be permanently removed." onClose={() => { if (!pending) onClose(); }} closeDisabled={pending} initialFocusRef={cancelRef}>
    <form onSubmit={remove} aria-busy={pending} className="space-y-5">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <fieldset disabled={pending} className="space-y-5">
        <PasswordField label="Current password" name="currentPassword" required autoComplete="current-password" disabled={pending} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
        <FormField label={`Type ${ACCOUNT_DELETE_CONFIRMATION} to confirm`} required><input name="confirmation" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required maxLength={ACCOUNT_DELETE_CONFIRMATION.length} autoComplete="off" spellCheck={false} className="w-full" /></FormField>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="acknowledged" required checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-brand-600" /><span>I understand that this permanently deletes my account and its associated data.</span></label>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4"><Button ref={cancelRef} variant="secondary" disabled={pending} onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" loading={pending} disabled={!ready}>{pending ? 'Deleting account…' : 'Permanently delete my account'}</Button></div>
    </form>
  </Dialog>;
}
export default function DeleteAccountSection({ userId }) {
  const [open, setOpen] = useState(false);
  return <Card className="max-w-3xl space-y-4 border-danger/40 p-5 sm:p-6">
    <h2 className="text-lg font-semibold text-danger">Danger Zone</h2>
    <p className="text-sm text-muted">Permanently delete your account and all associated agents, conversations, workflows, notifications and sessions. This cannot be undone.</p>
    <Button variant="danger" onClick={() => setOpen(true)}>Delete account</Button>
    {open && <DeleteAccountDialog userId={userId} onClose={() => setOpen(false)} />}
  </Card>;
}
