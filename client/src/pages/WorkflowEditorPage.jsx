import LoadingState from '../components/ui/LoadingState';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import WorkflowBuilder from '../features/workflows/WorkflowBuilder';
import { getWorkflow } from '../services/workflows.service';
import Button from '../components/ui/Button';

export default function WorkflowEditorPage() {
  const { workflowId } = useParams();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    if (!workflowId) return;
    const controller = new AbortController(); setState({ loading: true, data: null, error: null });
    getWorkflow(workflowId, controller.signal).then((data) => { if (!controller.signal.aborted) setState({ loading: false, data, error: null }); }).catch((error) => { if (!controller.signal.aborted) setState({ loading: false, data: null, error: error.message }); });
    return () => controller.abort();
  }, [workflowId, attempt]);
  if (!workflowId) return <WorkflowBuilder key="new" />;
  if (state.loading) return <LoadingState label="Loading workflow" count={1} />;
  if (state.error) return <div role="alert"><p className="mb-3 text-danger">{state.error}</p><Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button></div>;
  return <WorkflowBuilder key={state.data.id} initialWorkflow={state.data} />;
}
