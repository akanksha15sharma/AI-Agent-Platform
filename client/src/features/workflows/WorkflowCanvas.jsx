import { memo } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { moveStep, removeStep, toggleConnection } from './workflowGraph';

function WorkflowCanvas({ draft, agents, onChange, disabled, execution }) {
  const byId = new Map(agents.map((agent) => [agent.id, agent]));
  return <section aria-label="Visual workflow chain" className="space-y-3">
    <div className="rounded-lg border border-dashed border-line-strong p-3 text-center text-sm text-muted">Workflow input ↓</div>
    {!draft.steps.length && <Card className="p-8 text-center text-muted">Add an agent to start building your workflow.</Card>}
    {draft.steps.map((step, index) => {
      const agent = byId.get(step.agentId);
      const progress = execution.steps[step.id];
      const connected = draft.connections.some((edge) => edge.from === step.id && edge.to === draft.steps[index + 1]?.id);
      return <div key={step.id}>
        <Card draggable={!disabled} onDragStart={(event) => { event.dataTransfer.setData('text/workflow-step', step.id); event.dataTransfer.effectAllowed = 'move'; }} onDragOver={(event) => { if (!disabled) event.preventDefault(); }} onDrop={(event) => { event.preventDefault(); if (disabled) return; const from = draft.steps.findIndex((node) => node.id === event.dataTransfer.getData('text/workflow-step')); if (from >= 0) onChange(moveStep(draft, from, index)); }} className={`space-y-3 border-l-4 p-4 ${progress?.status === 'running' ? 'border-l-brand-600 ring-2 ring-brand-100' : progress?.status === 'completed' ? 'border-l-success' : progress?.status === 'failed' ? 'border-l-danger' : 'border-l-line-strong'}`}>
          <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-muted">Step {index + 1} · {progress?.status || 'not run'}</p><h3 className="break-words font-semibold">{agent?.name || 'Agent unavailable'}</h3></div><GripVertical className="h-5 w-5 shrink-0 text-subtle" aria-label="Drag to reorder, or use the arrow buttons" /></div>
          {!agent && <p className="text-sm text-danger">Remove or replace this step before saving or running.</p>}
          <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" disabled={disabled || index === 0} onClick={() => onChange(moveStep(draft, index, index - 1))} aria-label={`Move step ${index + 1} up`}><ArrowUp className="h-4 w-4" aria-hidden="true" />Up</Button><Button size="sm" variant="secondary" disabled={disabled || index === draft.steps.length - 1} onClick={() => onChange(moveStep(draft, index, index + 1))} aria-label={`Move step ${index + 1} down`}><ArrowDown className="h-4 w-4" aria-hidden="true" />Down</Button><Button size="sm" variant="ghost" disabled={disabled} onClick={() => onChange(removeStep(draft, step.id))} aria-label={`Remove step ${index + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove</Button></div>
        </Card>
        {index < draft.steps.length - 1 && <div className="flex flex-col items-center py-3"><ArrowDown className={`h-5 w-5 ${connected ? 'text-success' : 'text-subtle'}`} aria-hidden="true" /><Button size="sm" variant={connected ? 'secondary' : 'primary'} disabled={disabled} aria-pressed={connected} onClick={() => onChange(toggleConnection(draft, index))} aria-label={`${connected ? 'Disconnect' : 'Connect'} step ${index + 1} to step ${index + 2}`}>{connected ? 'Connected · click to disconnect' : `Connect ${index + 1} → ${index + 2}`}</Button></div>}
      </div>;
    })}
    <div className="rounded-lg border border-dashed border-line-strong p-3 text-center text-sm text-muted">↓ Final output</div>
  </section>;
}

export default memo(WorkflowCanvas);
