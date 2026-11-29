import { useId, useState } from 'react';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { renameConversation, deleteConversation } from '../../services/conversations.service';

export default function ConversationActions({ conversation, onRenamed, onDeleted }) {
  const inputId = useId();
  const [mode, setMode] = useState('');
  const [title, setTitle] = useState(conversation.title);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function save(event) {
    event.preventDefault(); if (pending) return;
    if (!title.trim()) { setError('Enter a conversation title.'); return; }
    setPending(true); setError('');
    try { const saved = await renameConversation(conversation.id, title.trim()); onRenamed(saved); setMode(''); }
    catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  async function remove() {
    if (pending) return; setPending(true); setError('');
    try { await deleteConversation(conversation.id); onDeleted(); }
    catch (err) { setError(err.message); setPending(false); }
  }
  const cancel = () => { if (!pending) { setMode(''); setError(''); } };
  return <div className="space-y-3">
    {error && mode !== 'delete' && <p role="alert" className="text-sm text-danger">{error}</p>}
    {mode === 'rename' ? <form onSubmit={save} className="space-y-3"><label htmlFor={inputId} className="block text-sm font-semibold">Conversation title</label><input id={inputId} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={100} disabled={pending} className="w-full" /><div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>{pending ? 'Saving…' : 'Save title'}</Button><Button size="sm" variant="ghost" disabled={pending} onClick={cancel}>Cancel</Button></div></form> : <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => { setTitle(conversation.title); setMode('rename'); }}>Rename</Button><Button size="sm" variant="ghost" onClick={() => { setError(''); setMode('delete'); }}>Delete</Button></div>}
    <ConfirmDialog open={mode === 'delete'} title="Delete conversation?" description={`“${conversation.title}” and all of its messages will be permanently removed.`} pending={pending} error={error} onClose={cancel} onConfirm={remove} />
  </div>;
}
