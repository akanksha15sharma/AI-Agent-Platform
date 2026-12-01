import { useEffect, useRef, useState } from 'react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import FormField from '../../components/ui/FormField';
import Avatar from '../../components/ui/Avatar';
import { prepareProfilePicture, profileNameError } from './profileLogic';

export default function ProfileForm({ user, onSave }) {
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(undefined);
  const [pending, setPending] = useState(false), [processing, setProcessing] = useState(false);
  const [error, setError] = useState(''), [message, setMessage] = useState('');
  const fileGeneration = useRef(0);
  useEffect(() => () => { fileGeneration.current += 1; }, []);
  const busy = pending || processing;
  const dirty = name !== user.name || avatar !== undefined;
  async function choosePicture(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    const current = ++fileGeneration.current;
    setProcessing(true); setError(''); setMessage('');
    try { const picture = await prepareProfilePicture(file); if (current === fileGeneration.current) setAvatar(picture); }
    catch (err) { if (current === fileGeneration.current) setError(err.message); }
    finally { if (current === fileGeneration.current) setProcessing(false); }
  }
  async function submit(event) {
    event.preventDefault(); if (busy || !dirty) return;
    const invalid = profileNameError(name); if (invalid) { setError(invalid); return; }
    setPending(true); setError(''); setMessage('');
    try {
      const saved = await onSave({ name: name.trim(), ...(avatar !== undefined ? { avatar } : {}) });
      setName(saved.name); setAvatar(undefined); setMessage('Profile updated.');
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <Card className="max-w-3xl space-y-4 p-5 sm:p-6">
    <h2 className="text-lg font-semibold">Your profile</h2>
    <p className="text-sm text-muted">Update your name and picture, then save your changes.</p>
    <form onSubmit={submit} aria-busy={busy} className="space-y-5">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p role="status" className="text-sm text-success">{message}</p>}
      <fieldset disabled={busy} className="space-y-5">
        <FormField label="Name" required><input name="name" autoComplete="name" required maxLength={100} value={name} onChange={(event) => { setName(event.target.value); setMessage(''); }} className="w-full" /></FormField>
        <div className="space-y-3"><Avatar name={name} avatarVersion={avatar === undefined ? user.avatarVersion : null} imageSrc={typeof avatar === 'string' ? avatar : undefined} size="lg" />
          <FormField label="Profile picture" description="JPEG, PNG or WebP up to 5 MB. Center-cropped to 256 × 256; image metadata is removed."><input type="file" name="profilePicture" accept="image/jpeg,image/png,image/webp" onChange={choosePicture} className="w-full text-sm" /></FormField>
          {avatar !== undefined && <p role="status" className="text-xs text-muted">{avatar === null ? 'Picture will be removed when you save.' : 'New picture selected. Save profile to upload it.'}</p>}
          <Button variant="secondary" size="sm" disabled={busy || avatar === null || (avatar === undefined && !user.avatarVersion)} onClick={() => { fileGeneration.current += 1; setAvatar(null); setMessage(''); setError(''); }}>Remove picture</Button>
        </div>
      </fieldset>
      <p className="break-words text-sm text-muted">Email: {user.email} (read-only)</p>
      {processing && <p role="status" className="text-sm text-muted">Preparing picture…</p>}
      <div className="flex flex-wrap gap-3"><Button type="submit" loading={pending} disabled={busy || !dirty}>{pending ? 'Saving profile…' : 'Save profile'}</Button><Button variant="ghost" disabled={busy || !dirty} onClick={() => { fileGeneration.current += 1; setName(user.name); setAvatar(undefined); setError(''); setMessage(''); }}>Discard changes</Button></div>
    </form>
  </Card>;
}
