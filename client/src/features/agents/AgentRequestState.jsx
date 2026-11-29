import LoadingState from '../../components/ui/LoadingState';
import Button from '../../components/ui/Button';
export default function AgentRequestState({ loading, error, reload }) {
  if (loading) return <LoadingState label="Loading agents" />;
  if (error) return <div role="alert" className="my-6 rounded-lg border border-danger/25 bg-danger-soft p-4"><p className="mb-3 text-danger">{error}</p><Button variant="secondary" onClick={reload}>Try again</Button></div>;
  return null;
}
