import { Bot } from 'lucide-react';
import { useAgents } from '../hooks/useAgents';
import AgentCard from '../features/agents/AgentCard';
import AgentRequestState from '../features/agents/AgentRequestState';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';

export default function AgentsPage() {
  const state = useAgents();
  return <div className="space-y-6">
    <div className="flex items-center justify-between gap-4"><h1 className="text-3xl font-semibold">My Agents</h1><Button to="/agents/new">Create agent</Button></div>
    <AgentRequestState {...state} />
    {state.data && (state.data.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{state.data.map((agent) => <AgentCard key={agent.id} agent={agent} />)}</div> : <Card><EmptyState icon={Bot} title="No agents yet" description="Create your first agent to get started."><Button to="/agents/new">Create agent</Button></EmptyState></Card>)}
  </div>;
}
