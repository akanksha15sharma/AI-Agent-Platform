import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAgents } from '../../hooks/useAgents';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import WorkflowCanvas from './WorkflowCanvas';
import ExecutionPanel from './ExecutionPanel';
import { blankWorkflow, workflowDraft, chainConnections, isConnected, reduceExecution } from './workflowGraph';
import { saveWorkflow, executeWorkflow } from '../../services/workflows.service';

export default function WorkflowBuilder({ initialWorkflow }) {
  const navigate = useNavigate();
  const agents = useAgents();
  const [saved, setSaved] = useState(initialWorkflow || null);
  const [draft, setDraft] = useState(() => initialWorkflow ? workflowDraft(initialWorkflow) : blankWorkflow());
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [execution, setExecution] = useState({ status: 'idle', steps: {}, output: '', error: '' });
  const controller = useRef(null);
  const mounted = useRef(false);
  const owned = useMemo(() => agents.data || [], [agents.data]);
  const savedDraft = useMemo(() => saved ? JSON.stringify(workflowDraft(saved)) : null, [saved]);
  const dirty = useMemo(() => !saved || JSON.stringify(draft) !== savedDraft, [draft, saved, savedDraft]);
  const ownedIds = useMemo(() => new Set(owned.map((agent) => agent.id)), [owned]);
  const missing = useMemo(() => draft.steps.some((step) => !ownedIds.has(step.agentId)), [draft.steps, ownedIds]);
  const visibleAgents = useMemo(() => { const query = search.trim().toLowerCase(); return owned.filter((agent) => agent.name.toLowerCase().includes(query)); }, [owned, search]);
  const reason = !saved || dirty ? 'Save your current workflow before running.' : agents.loading ? 'Loading agents…' : agents.error ? 'Reload your agents before running.' : missing ? 'Remove unavailable agents before running.' : !isConnected(draft) ? 'Add agents and connect every step before running.' : '';
  const enabled = !reason && !saving;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); }; }, []);
  useEffect(() => { if (!cooldown) return; const timer = setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000); return () => clearTimeout(timer); }, [cooldown]);
  const change = useCallback((next) => { setDraft(next); setExecution({ status: 'idle', steps: {}, output: '', error: '' }); }, []);
  async function save(event) {
    event.preventDefault(); if (saving || running) return;
    setSaving(true); setError('');
    try {
      const row = await saveWorkflow(draft, saved); setSaved(row); setDraft(workflowDraft(row));
      if (!saved) navigate(`/workflows/${row.id}`, { replace: true });
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  async function run(event) {
    event.preventDefault(); if (!enabled || controller.current || cooldown || !input.trim()) return;
    const request = new AbortController(); controller.current = request; setRunning(true);
    setExecution({ status: 'running', steps: {}, output: '', error: '' });
    try { await executeWorkflow(saved.id, input.trim(), request.signal, (progress) => { if (mounted.current) setExecution((old) => reduceExecution(old, progress)); }, saved.revision); }
    catch (err) {
      if (!mounted.current) return;
      setExecution((old) => reduceExecution(old, { type: err.name === 'AbortError' ? 'cancelled' : 'error', message: err.name === 'AbortError' ? 'Execution cancelled. Remaining steps were not started.' : err.message }));
      if (err.status === 429) setCooldown(Math.min(3600, Math.max(1, err.retryAfter || 60)));
    } finally { controller.current = null; if (mounted.current) setRunning(false); }
  }
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Workflow builder</h1><Button to="/workflows" variant="ghost">All workflows</Button></div>
    <Card className="p-5"><form onSubmit={save} className="space-y-4" aria-busy={saving}>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <fieldset disabled={saving || running} className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Workflow name<input required maxLength={100} value={draft.name} onChange={(event) => change({ ...draft, name: event.target.value })} className="mt-1 block w-full rounded-lg border border-line-strong px-3 py-2" /></label><label className="text-sm font-medium">Description<input maxLength={1000} value={draft.description} onChange={(event) => change({ ...draft, description: event.target.value })} className="mt-1 block w-full rounded-lg border border-line-strong px-3 py-2" /></label></fieldset>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={saving || running || agents.loading || Boolean(agents.error)}>{saving ? 'Saving…' : isConnected(draft) ? 'Save workflow' : 'Save draft'}</Button><span className="text-xs text-muted">{dirty ? 'Unsaved changes' : `Saved · revision ${saved.revision}`}</span></div>
    </form></Card>
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <Card className="space-y-4 p-5 lg:sticky lg:top-24"><h2 className="font-semibold">Your agents</h2><p className="text-xs text-muted">Add up to 8 steps. You may use an agent more than once.</p>
        {agents.loading && <p role="status" className="text-sm text-muted">Loading agents…</p>}
        {agents.error && <div role="alert"><p className="mb-2 text-sm text-danger">{agents.error}</p><Button variant="secondary" onClick={agents.reload}>Try again</Button></div>}
        {agents.data && <><label className="block text-sm">Find an agent<input value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2" /></label><div className="max-h-96 space-y-3 overflow-y-auto">{visibleAgents.map((agent) => <div key={agent.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted p-3"><span className="min-w-0 break-words text-sm font-medium">{agent.name}</span><Button size="sm" variant="secondary" disabled={running || saving || draft.steps.length >= 8} onClick={() => change({ ...draft, steps: [...draft.steps, { id: crypto.randomUUID(), agentId: agent.id }] })} aria-label={`Add ${agent.name} to workflow`}>Add</Button></div>)}</div>{!owned.length && <p className="text-sm text-muted">No agents yet. <a href="/agents/new" className="text-accent">Create an agent</a> first.</p>}{owned.length > 0 && !visibleAgents.length && <p className="text-sm text-muted">No matching agents.</p>}</>}
      </Card>
      <div className="space-y-5 lg:col-span-2"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">Connect steps to run top to bottom. Drag or use arrows to reorder.</p><Button size="sm" variant="secondary" disabled={running || saving || draft.steps.length < 2} onClick={() => change({ ...draft, connections: chainConnections(draft.steps) })}>Connect all</Button></div>
        <WorkflowCanvas draft={draft} agents={owned} onChange={change} disabled={running || saving || agents.loading} execution={execution} />
        <ExecutionPanel input={input} setInput={setInput} execution={execution} running={running} enabled={enabled} reason={reason} cooldown={cooldown} onRun={run} onCancel={() => controller.current?.abort()} totalSteps={draft.steps.length} />
      </div>
    </div>
  </div>;
}
