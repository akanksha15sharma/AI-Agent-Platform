import { getTemplate, templateToAgent } from '../features/templates/templateCatalog';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import { useParams, useSearchParams } from 'react-router-dom';
import { useAgents } from '../hooks/useAgents';
import AgentForm from '../features/agents/AgentForm';
import AgentRequestState from '../features/agents/AgentRequestState';

function EditAgent({ id }) {
  const state = useAgents(id);
  return <><AgentRequestState {...state} />{state.data && <AgentForm key={state.data.id} agent={state.data} />}</>;
}
export default function AgentEditorPage() {
  const { agentId } = useParams();
  const [params] = useSearchParams();
  const templateId = params.get('template');
  const template = getTemplate(templateId);
  if (!agentId && templateId !== null && !template) {
    return <Card><EmptyState title="Template not found" description="Choose an available template or create an agent from scratch."><div className="flex gap-3"><Button to="/explore">Browse templates</Button><Button to="/agents/new" variant="secondary">Start from scratch</Button></div></EmptyState></Card>;
  }
  return <div className="space-y-6"><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{agentId ? 'Edit agent' : 'Create agent'}</h1>{agentId ? <EditAgent id={agentId} /> : <>{template && <p className="text-sm text-muted">Based on <strong>{template.name}</strong>. Customize any field before saving. New agents start as drafts.</p>}<AgentForm key={template?.id || 'blank'} initialValues={template ? templateToAgent(template) : undefined} cancelTo={template ? '/explore' : undefined} /></>}</div>;
}
