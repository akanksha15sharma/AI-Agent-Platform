import { useEffect, useState } from 'react';
import { Workflow } from 'lucide-react';
import { listWorkflows, deleteWorkflow } from '../services/workflows.service';
import { isConnected } from '../features/workflows/workflowGraph';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';

export default function WorkflowsPage() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController(); setState({ loading: true, data: null, error: null });
    listWorkflows(controller.signal).then((data) => { if (!controller.signal.aborted) setState({ loading: false, data, error: null }); }).catch((err) => { if (!controller.signal.aborted) setState({ loading: false, data: null, error: err.message }); });
    return () => controller.abort();
  }, [attempt]);
  async function remove(id) {
    if (deleting) return; setDeleting(true); setError('');
    try { await deleteWorkflow(id); setConfirm(null); setAttempt((value) => value + 1); }
    catch (err) { setError(err.message); }
    finally { setDeleting(false); }
  }
  return <div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-semibold">Workflows</h1><Button to="/workflows/new">Create workflow</Button></div>
    <p className="text-slate-600">Connect your agents into a sequential chain and pass each output to the next step.</p>
    {state.loading && <p role="status" className="text-slate-500">Loading workflows…</p>}
    {state.error && <div role="alert"><p className="mb-3 text-red-700">{state.error}</p><Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button></div>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {state.data?.length === 0 && <Card><EmptyState icon={Workflow} title="No workflows yet" description="Create a workflow and add your first agent."><Button to="/workflows/new">Create workflow</Button></EmptyState></Card>}
    <div className="grid gap-4 md:grid-cols-2">{state.data?.map((row) => <Card key={row.id} className="space-y-4 p-5"><h2 className="break-words text-lg font-semibold">{row.name}</h2><p className="break-words text-sm text-slate-600">{row.description}</p><p className="text-xs text-slate-500">{row.steps.length} steps · {isConnected(row) ? 'Connected chain' : 'Draft: connections incomplete'}</p><Button to={`/workflows/${row.id}`} size="sm">Open builder</Button>{confirm === row.id ? <div className="space-y-2 rounded-lg bg-red-50 p-3"><p className="text-sm">Permanently delete this workflow?</p><div className="flex gap-2"><Button size="sm" disabled={deleting} onClick={() => remove(row.id)}>{deleting ? 'Deleting…' : 'Confirm deletion'}</Button><Button size="sm" variant="secondary" disabled={deleting} onClick={() => setConfirm(null)}>Cancel</Button></div></div> : <Button size="sm" variant="ghost" onClick={() => setConfirm(row.id)}>Delete</Button>}</Card>)}</div>
  </div>;
}
