import PageHeader from '../components/ui/PageHeader';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import LoadingState from '../components/ui/LoadingState';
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
  return <div className="space-y-6"><PageHeader title="Workflows" description="Connect your agents into a sequential chain and pass each output to the next step." actions={<Button to="/workflows/new">Create workflow</Button>} />
    {state.loading && <LoadingState label="Loading workflows" />}
    {state.error && <div role="alert"><p className="mb-3 text-danger">{state.error}</p><Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button></div>}
    {error && !confirm && <p role="alert" className="text-danger">{error}</p>}
    {state.data?.length === 0 && <Card><EmptyState icon={Workflow} title="No workflows yet" description="Create a workflow and add your first agent."><Button to="/workflows/new">Create workflow</Button></EmptyState></Card>}
    <div className="grid gap-4 md:grid-cols-2">{state.data?.map((row) => <Card key={row.id} className="space-y-4 p-5"><h2 className="break-words text-lg font-semibold">{row.name}</h2><p className="break-words text-sm text-muted">{row.description}</p><p className="text-xs text-muted">{row.steps.length} steps · {isConnected(row) ? 'Connected chain' : 'Draft: connections incomplete'}</p><Button to={`/workflows/${row.id}`} size="sm">Open builder</Button><Button size="sm" variant="ghost" onClick={() => { setError(''); setConfirm(row.id); }}>Delete</Button></Card>)}</div>
    <ConfirmDialog open={Boolean(confirm)} title="Delete workflow?" description="This permanently removes the saved workflow definition." pending={deleting} error={error} onConfirm={() => remove(confirm)} onClose={() => { if (!deleting) { setConfirm(null); setError(''); } }} />
  </div>;
}
