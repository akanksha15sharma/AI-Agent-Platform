import Button from '../../components/ui/Button';
export default function AgentRequestState({ loading, error, reload }) {
  if (loading) return <p role="status" className="py-8 text-slate-500">Loading agents…</p>;
  if (error) return <div role="alert" className="my-6 rounded-lg border border-red-200 bg-red-50 p-4"><p className="mb-3 text-red-700">{error}</p><Button variant="secondary" onClick={reload}>Try again</Button></div>;
  return null;
}
