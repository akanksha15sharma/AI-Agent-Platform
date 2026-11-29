import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAgents } from '../hooks/useAgents';
import { deleteAgent } from '../services/agents.service';
import ConversationList from '../features/conversations/ConversationList';
import AgentRequestState from '../features/agents/AgentRequestState';
import { categoryMeta, statusMeta } from '../features/agents/agentMeta';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';

export default function AgentDetailPage() {
  const { agentId } = useParams();
  const state = useAgents(agentId);
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (deleting) return;
    setDeleting(true); setError('');
    try { await deleteAgent(agentId); navigate('/agents'); }
    catch (err) { setError(err.message); setDeleting(false); }
  }
  const agent = state.data;
  return <div className="space-y-6"><Button to="/agents" variant="ghost">Back to agents</Button><AgentRequestState {...state} />{agent && <><Card className="max-w-3xl space-y-5 p-6">
    <div className="flex items-center justify-between gap-4"><h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{agent.name}</h1><Badge tone={statusMeta[agent.status].tone}>{statusMeta[agent.status].label}</Badge></div>
    <p className="text-sm text-muted">{categoryMeta[agent.category].label}</p><p className="whitespace-pre-wrap break-words text-muted">{agent.description}</p>
    <div><h2 className="mb-2 font-semibold">Instructions</h2><p className="whitespace-pre-wrap break-words text-muted">{agent.instructions}</p></div>
    {error && !confirming && <p role="alert" className="text-danger">{error}</p>}
    <div className="flex flex-wrap gap-3"><Button to={`/agents/${agent.id}/edit`}>Edit agent</Button><Button variant="secondary" onClick={() => { setError(''); setConfirming(true); }}>Delete agent</Button></div>
    <ConfirmDialog open={confirming} title="Delete agent?" description={`“${agent.name}” will be permanently deleted. Saved conversations remain readable.`} pending={deleting} error={error} onConfirm={remove} onClose={() => { if (!deleting) { setConfirming(false); setError(''); } }} />
  </Card><ConversationList key={agent.id} agent={agent} /></>}</div>;
}
