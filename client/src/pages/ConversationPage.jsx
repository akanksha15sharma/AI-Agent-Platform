import { mergeConversationRename, mergeConversationSnapshot } from '../features/conversations/conversationState';
import LoadingState from '../components/ui/LoadingState';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getConversation } from '../services/conversations.service';
import AgentChat from '../features/chat/AgentChat';
import ConversationActions from '../features/conversations/ConversationActions';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';

export default function ConversationPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, data: null, error: null });
    getConversation(conversationId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ loading: false, data, error: null }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ loading: false, data: null, error: error.message }); });
    return () => controller.abort();
  }, [conversationId, attempt]);
  const saved = (conversation) => setState((old) => old.data ? { ...old, data: { ...old.data, conversation: mergeConversationSnapshot(old.data.conversation, conversation) } } : old);
  return <div className="space-y-6">
    <Button to="/chat-history" variant="ghost">Back to Chat History</Button>
    {state.loading && <LoadingState label="Loading conversation" count={1} />}
    {state.error && <div role="alert"><p className="mb-3 text-danger">{state.error}</p><Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button></div>}
    {state.data && <><Card className="max-w-3xl space-y-4 p-5"><h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{state.data.conversation.title}</h1><p className="text-sm text-muted">Agent: {state.data.conversation.agentName}</p>{state.data.agent && <Button to={`/agents/${state.data.agent.id}`} variant="ghost" size="sm">View agent</Button>}<ConversationActions conversation={state.data.conversation} onRenamed={(renamed) => setState((old) => old.data ? { ...old, data: { ...old.data, conversation: mergeConversationRename(old.data.conversation, renamed) } } : old)} onDeleted={() => navigate('/chat-history', { replace: true })} /></Card>
      <AgentChat key={state.data.conversation.id} conversation={state.data.conversation} agent={state.data.agent} onSaved={saved} onRefreshed={(data) => setState({ loading: false, data, error: null })} />
    </>}
  </div>;
}
