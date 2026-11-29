import LoadingState from '../../components/ui/LoadingState';
import { useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { useAgents } from '../../hooks/useAgents';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import ConversationActions from './ConversationActions';
import { createConversation, listConversations } from '../../services/conversations.service';

function CreateForm({ agents, fixedAgent }) {
  const navigate = useNavigate();
  const id = useId();
  const [agentId, setAgentId] = useState('');
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function create(event) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError('');
    try { const saved = await createConversation(fixedAgent?.id || agentId, title); navigate(`/conversations/${saved.id}`); }
    catch (err) { setError(err.message); setPending(false); }
  }
  if (!agents.length) return <p className="text-sm text-muted">Create an agent before starting a conversation. <Link to="/agents/new" className="text-accent">Create agent</Link></p>;
  return <form onSubmit={create} className="space-y-3" aria-busy={pending}>
    <h3 className="font-medium">New conversation</h3>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
      {!fixedAgent && <label htmlFor={`${id}-agent`} className="text-sm font-medium">Agent<select id={`${id}-agent`} value={agentId} onChange={(event) => setAgentId(event.target.value)} required className="mt-1 block w-full rounded-lg border border-line-strong bg-surface px-3 py-2"><option value="">Choose an agent</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}
      <label htmlFor={`${id}-title`} className="text-sm font-medium">Title (optional)<input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} placeholder="New conversation" className="mt-1 block w-full rounded-lg border border-line-strong px-3 py-2" /></label>
    </fieldset>
    <Button type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create conversation'}</Button>
  </form>;
}
function GlobalCreate() {
  const state = useAgents();
  if (state.loading) return <p role="status" className="text-sm text-muted">Loading your agents…</p>;
  if (state.error) return <div role="alert"><p className="mb-3 text-sm text-danger">{state.error}</p><Button variant="secondary" onClick={state.reload}>Retry loading agents</Button></div>;
  return <CreateForm agents={state.data} />;
}

export default function ConversationList({ agent }) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const reload = () => setAttempt((value) => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, data: null, error: null });
    listConversations(agent?.id, page, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ loading: false, data, error: null }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ loading: false, data: null, error: error.message }); });
    return () => controller.abort();
  }, [agent?.id, page, attempt]);
  return <section className="space-y-5" aria-label={agent ? 'Agent conversations' : 'Conversation history'}>
    <Card className="p-5">{agent ? <CreateForm agents={[agent]} fixedAgent={agent} /> : <GlobalCreate />}</Card>
    {state.loading && <LoadingState label="Loading conversations" count={2} />}
    {state.error && <div role="alert" className="space-y-3 rounded-lg border border-danger/25 bg-danger-soft p-4"><p className="text-danger">{state.error}</p><Button variant="secondary" onClick={reload}>Try again</Button></div>}
    {state.data?.items.length === 0 && <Card><EmptyState icon={MessagesSquare} title="No conversations on this page" description="Start a conversation above or return to an earlier page." /></Card>}
    <div className="grid gap-4 sm:grid-cols-2">{state.data?.items.map((conversation) => <Card key={conversation.id} className="space-y-4 p-5">
      <div><Link to={`/conversations/${conversation.id}`} className="break-words text-lg font-semibold text-accent hover:underline">{conversation.title}</Link><p className="mt-1 text-sm text-muted">{conversation.agentName} · {conversation.revision} exchanges</p><p className="mt-1 text-xs text-subtle">Updated {new Date(conversation.updatedAt).toLocaleString()}</p></div>
      {conversation.lastMessage && <p className="line-clamp-2 break-words text-sm text-muted">{conversation.lastMessage}</p>}
      <Button to={`/conversations/${conversation.id}`} size="sm">Resume conversation</Button>
      <ConversationActions conversation={conversation} onRenamed={reload} onDeleted={reload} />
    </Card>)}</div>
    <div className="flex items-center gap-3"><Button variant="secondary" disabled={state.loading || page === 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span className="text-sm text-muted">Page {page}</span><Button variant="secondary" disabled={state.loading || !state.data?.hasMore} onClick={() => setPage((value) => value + 1)}>Next</Button></div>
  </section>;
}
