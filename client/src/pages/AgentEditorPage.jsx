import { useParams } from 'react-router-dom';
import { useAgents } from '../hooks/useAgents';
import AgentForm from '../features/agents/AgentForm';
import AgentRequestState from '../features/agents/AgentRequestState';

function EditAgent({ id }) {
  const state = useAgents(id);
  return <><AgentRequestState {...state} />{state.data && <AgentForm key={state.data.id} agent={state.data} />}</>;
}
export default function AgentEditorPage() {
  const { agentId } = useParams();
  return <div className="space-y-6"><h1 className="text-3xl font-semibold">{agentId ? 'Edit agent' : 'Create agent'}</h1>{agentId ? <EditAgent id={agentId} /> : <AgentForm />}</div>;
}
