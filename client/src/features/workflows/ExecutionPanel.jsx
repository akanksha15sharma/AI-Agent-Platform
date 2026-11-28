import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';

export default function ExecutionPanel({ input, setInput, execution, running, enabled, reason, cooldown, onRun, onCancel, totalSteps }) {
  const completed = Object.values(execution.steps).filter((step) => step.status === 'completed').length;
  return <Card className="space-y-4 p-5">
    <h2 className="text-lg font-semibold">Run workflow</h2>
    <p className="text-xs text-slate-500">Steps run top to bottom. Each output becomes the next agent&rsquo;s input. Runs stop after 120 seconds. Outputs stay on this page; leaving cancels an active run.</p>
    <form onSubmit={onRun} className="space-y-3"><label htmlFor="workflow-input" className="block text-sm font-medium">Starting input</label><textarea id="workflow-input" value={input} onChange={(event) => setInput(event.target.value)} maxLength={8000} required rows={4} disabled={running} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-brand-600" placeholder="What should the first agent work on?" />
      {!enabled && !running && <p className="text-sm text-amber-700">{reason}</p>}
      <div className="flex gap-3"><Button type="submit" disabled={!enabled || running || !input.trim() || cooldown > 0}>{cooldown ? `Wait ${cooldown}s` : running ? 'Running…' : 'Run saved workflow'}</Button>{running && <Button variant="secondary" onClick={onCancel}>Cancel execution</Button>}</div>
    </form>
    {execution.status !== 'idle' && <div role="status" className="space-y-2"><p className="text-sm font-medium capitalize">{execution.status} · {completed}/{execution.totalSteps || totalSteps} steps completed</p><progress aria-label="Workflow execution progress" max={execution.totalSteps || totalSteps || 1} value={completed} className="h-2 w-full accent-brand-600" /></div>}
    {execution.error && <p role={execution.status === 'failed' ? 'alert' : 'status'} className={execution.status === 'failed' ? 'text-sm text-red-700' : 'text-sm text-slate-500'}>{execution.error}</p>}
    {Object.values(execution.steps).sort((a, b) => a.index - b.index).map((step) => <details key={step.stepId} open className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold">Step {step.index + 1}: {step.agentName} · {step.status}</summary><p className="mb-1 mt-3 text-xs font-medium text-slate-500">Input</p><p className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-sm text-slate-600">{step.input}</p>{step.output && <><p className="mb-1 mt-3 text-xs font-medium text-slate-500">Output</p><p className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-sm">{step.output}</p>{step.truncated && <p className="mt-2 text-xs text-amber-700">This output reached the model limit; the next step receives the truncated text.</p>}</>}</details>)}
    {execution.status === 'completed' && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4"><h3 className="mb-2 font-semibold">Final output</h3><p className="whitespace-pre-wrap break-words text-sm">{execution.output}</p></div>}
  </Card>;
}
