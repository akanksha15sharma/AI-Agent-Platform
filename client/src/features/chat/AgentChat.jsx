import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { chatWithAgent } from '../../services/agents.service';

export default function AgentChat({ agent }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const requestRef = useRef(null);
  const mounted = useRef(false);
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const contextFull = messages.length >= 22;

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
    const history = [...messages.map(({ role, content: text }) => ({ role, content: text })), { role: 'user', content }];
    if (history.reduce((count, message) => count + message.content.length, 0) > 32000) {
      setError('Chat context is too long. Start a new chat.');
      return;
    }
    const controller = new AbortController();
    requestRef.current = controller;
    setPending(content); setDraft(''); setError('');
    try {
      const response = await chatWithAgent(agent.id, history, controller.signal);
      if (mounted.current && !controller.signal.aborted) {
        setMessages([...history, { role: 'assistant', content: response.reply, truncated: response.truncated }]);
      }
    } catch (err) {
      if (!mounted.current) return;
      setDraft(content);
      if (err.name !== 'AbortError') {
        setError(err.message);
        if (err.status === 429) setCooldown(Math.min(3600, Math.max(1, err.retryAfter || 60)));
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      if (mounted.current) { setPending(''); inputRef.current?.focus(); }
    }
  }
  function reset() {
    setMessages([]); setDraft(''); setError(''); inputRef.current?.focus();
  }

  return <Card className="max-w-3xl overflow-hidden">
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 p-5">
      <h2 className="flex items-center gap-2 font-semibold"><MessageSquare className="h-5 w-5 text-brand-600" aria-hidden="true" />Chat with {agent.name}</h2>
      <Button variant="ghost" size="sm" disabled={Boolean(pending)} onClick={reset}>New chat</Button>
    </div>
    <p className="px-5 pt-4 text-xs text-slate-500">Uses this agent&rsquo;s saved instructions. Messages are not saved; leaving or reloading clears this chat. Messages and instructions are sent to Google Gemini.</p>
    <div ref={logRef} role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" className="max-h-[32rem] min-h-40 space-y-4 overflow-y-auto p-5">
      {!messages.length && !pending && <p className="py-8 text-center text-sm text-slate-500">Send a message to run this agent.</p>}
      {messages.map((message, index) => <div key={index} className={message.role === 'user' ? 'ml-6 rounded-xl bg-brand-50 p-4' : 'mr-6 rounded-xl bg-slate-50 p-4'}>
        <p className="mb-1 text-xs font-semibold text-slate-500">{message.role === 'user' ? 'You' : agent.name}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{message.content}</p>
        {message.truncated && <p className="mt-2 text-xs text-amber-700">Reply reached the output limit. Ask the agent to continue.</p>}
      </div>)}
      {pending && <><div className="ml-6 rounded-xl bg-brand-50 p-4"><p className="mb-1 text-xs font-semibold text-slate-500">You</p><p className="whitespace-pre-wrap break-words text-sm">{pending}</p></div><p role="status" className="text-sm text-slate-500">Generating a reply…</p></>}
    </div>
    <form onSubmit={send} aria-busy={Boolean(pending)} className="space-y-3 border-t border-slate-100 p-5">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {contextFull && <p role="status" className="text-sm text-amber-700">This chat has reached its turn limit. Start a new chat to continue.</p>}
      <label htmlFor="agent-chat-message" className="block text-sm font-medium">Message</label>
      <textarea ref={inputRef} id="agent-chat-message" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={8000} rows={3} disabled={Boolean(pending) || contextFull} placeholder="Ask your agent a question…" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-brand-600 disabled:bg-slate-50" onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); }
      }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500">Enter to send · Shift+Enter for a new line</span>
        {pending ? <Button variant="secondary" onClick={() => requestRef.current?.abort()}>Stop</Button> : <Button type="submit" disabled={!draft.trim() || cooldown > 0 || contextFull}><Send className="h-4 w-4" aria-hidden="true" />{cooldown ? `Wait ${cooldown}s` : 'Send message'}</Button>}
      </div>
    </form>
  </Card>;
}
