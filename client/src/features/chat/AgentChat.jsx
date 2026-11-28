import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { getConversation, sendConversationMessage } from '../../services/conversations.service';

export default function AgentChat({ conversation, agent, onSaved, onRefreshed }) {
  const messages = conversation.messages;
  const retryRef = useRef(null);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const requestRef = useRef(null);
  const mounted = useRef(false);
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const contextFull = messages.length >= 200;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; requestRef.current?.abort(); };
  }, []);
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, pending]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function send(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || requestRef.current || cooldown || contextFull) return;
    if (!agent) return;
    const requestId = retryRef.current?.content === content ? retryRef.current.requestId : crypto.randomUUID();
    retryRef.current = { content, requestId };
    const controller = new AbortController();
    requestRef.current = controller;
    setPending(content); setDraft(''); setError('');
    try {
      const response = await sendConversationMessage(conversation.id, { content, requestId, revision: conversation.revision }, controller.signal);
      if (mounted.current && !controller.signal.aborted) {
        onSaved(response.conversation);
        retryRef.current = null;
      }
    } catch (err) {
      if (!mounted.current) return;
      setDraft(content);
      setError(err.name === 'AbortError' ? 'Request stopped. Checking saved history…' : err.message);
      if (err.status === 429) setCooldown(Math.min(3600, Math.max(1, err.retryAfter || 60)));
      // A network failure can happen after the atomic save. Reconcile before retrying.
      const check = new AbortController();
      requestRef.current = check;
      try {
        const fresh = await getConversation(conversation.id, check.signal);
        if (mounted.current && !check.signal.aborted) {
          onRefreshed(fresh);
          if (fresh.conversation.messages.some((message) => message.requestId === requestId)) {
            setDraft(''); setError(''); retryRef.current = null;
          } else if (err.name === 'AbortError') setError('Request stopped. Saved history has been refreshed.');
        }
      } catch (refreshError) {
        if (mounted.current && refreshError.name !== 'AbortError') setError(`${err.name === 'AbortError' ? 'Request stopped.' : err.message} Could not refresh saved history; reload before retrying.`);
      }
    } finally {
      requestRef.current = null;
      if (mounted.current) { setPending(''); inputRef.current?.focus(); }
    }
  }

  return <Card className="max-w-3xl overflow-hidden">
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 p-5">
      <h2 className="flex items-center gap-2 font-semibold"><MessageSquare className="h-5 w-5 text-brand-600" aria-hidden="true" />{agent ? `Chat with ${agent.name}` : 'Saved conversation'}</h2>
      <span className="text-xs text-slate-500">Saved in MongoDB</span>
    </div>
    <p className="px-5 pt-4 text-xs text-slate-500">Completed exchanges are saved in MongoDB. Current agent instructions and recent messages are sent to Google Gemini.</p>
    <div ref={logRef} role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" className="max-h-[32rem] min-h-40 space-y-4 overflow-y-auto p-5">
      {!messages.length && !pending && <p className="py-8 text-center text-sm text-slate-500">{agent ? 'Send a message to run this agent.' : 'This conversation has no saved messages.'}</p>}
      {messages.map((message, index) => <div key={index} className={message.role === 'user' ? 'ml-6 rounded-xl bg-brand-50 p-4' : 'mr-6 rounded-xl bg-slate-50 p-4'}>
        <p className="mb-1 text-xs font-semibold text-slate-500">{message.role === 'user' ? 'You' : conversation.agentName}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{message.content}</p>
        {message.truncated && <p className="mt-2 text-xs text-amber-700">Reply reached the output limit. Ask the agent to continue.</p>}
      </div>)}
      {pending && <><div className="ml-6 rounded-xl bg-brand-50 p-4"><p className="mb-1 text-xs font-semibold text-slate-500">You</p><p className="whitespace-pre-wrap break-words text-sm">{pending}</p></div><p role="status" className="text-sm text-slate-500">Generating a reply…</p></>}
    </div>
    <form onSubmit={send} aria-busy={Boolean(pending)} className="space-y-3 border-t border-slate-100 p-5">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!agent && <p role="status" className="text-sm text-amber-700">This agent is no longer available. Saved messages are read-only.</p>}
      {contextFull && <p role="status" className="text-sm text-amber-700">This conversation has reached 100 turns. Create another conversation to continue.</p>}
      <label htmlFor="agent-chat-message" className="block text-sm font-medium">Message</label>
      <textarea ref={inputRef} id="agent-chat-message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={8000} rows={3} disabled={Boolean(pending) || contextFull || !agent} placeholder="Ask your agent a question…" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-brand-600 disabled:bg-slate-50" onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); }
      }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500">Enter to send · Shift+Enter for a new line</span>
        {pending ? <Button variant="secondary" onClick={() => requestRef.current?.abort()}>Stop</Button> : <Button type="submit" disabled={!draft.trim() || cooldown > 0 || contextFull || !agent}><Send className="h-4 w-4" aria-hidden="true" />{cooldown ? `Wait ${cooldown}s` : 'Send message'}</Button>}
      </div>
    </form>
  </Card>;
}
