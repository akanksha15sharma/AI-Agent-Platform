import { useId, useState } from 'react';
import Button from '../../components/ui/Button';
import { renameConversation, deleteConversation } from '../../services/conversations.service';

export default function ConversationActions({ conversation, onRenamed, onDeleted }) {
  const inputId = useId();
  const [mode, setMode] = useState('');
  const [title, setTitle] = useState(conversation.title);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function save(event) {
    event.preventDefault();
    if (pending) return;
    if (!title.trim()) { setError('Enter a conversation title.'); return; }
    setPending(true); setError('');
    try { const saved = await renameConversation(conversation.id, title.trim()); onRenamed(saved); setMode(''); }
    catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  async function remove() {
    if (pending) return;
    setPending(true); setError('');
    try { await deleteConversation(conversation.id); onDeleted(); }
    catch (err) { setError(err.message); setPending(false); }
  }
  return <div className="space-y-3">
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {mode === 'rename' ? <form onSubmit={save} className="space-y-3">
      <label htmlFor={inputId} className="block text-sm font-medium">Conversation title</label>
      <input id={inputId} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={100} disabled={pending} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-brand-600" />
      <div className="flex gap-2"><Button type="submit" size="sm" disabled={pending}>{pending ? 'Saving…' : 'Save title'}</Button><Button size="sm" variant="ghost" disabled={pending} onClick={() => { setMode(''); setError(''); }}>Cancel</Button></div>
    </form> : mode === 'delete' ? <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3"><p className="text-sm">Permanently delete this conversation and all its messages?</p><div className="flex gap-2"><Button size="sm" disabled={pending} onClick={remove}>{pending ? 'Deleting…' : 'Confirm deletion'}</Button><Button size="sm" variant="secondary" disabled={pending} onClick={() => { setMode(''); setError(''); }}>Cancel</Button></div></div> : <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => { setTitle(conversation.title); setMode('rename'); }}>Rename</Button><Button size="sm" variant="ghost" onClick={() => setMode('delete')}>Delete</Button></div>}
  </div>;
}
