import { useHealthCheck } from '../hooks/useHealthCheck';

const dot = {
  loading: 'bg-warning',
  ok: 'bg-success',
  error: 'bg-danger',
};

export default function ApiStatus() {
  const { status, data, error } = useHealthCheck();

  const label = {
    loading: 'Checking API…',
    ok: 'API online',
    error: error,
  }[status];

  return (
    <div
      role="status"
      className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-body"
    >
      <span className={`h-2 w-2 rounded-full ${dot[status]}`} aria-hidden="true" />
      <span>
        {label}
        {status === 'ok' && (
          <span className="text-muted"> · database {data.database}</span>
        )}
      </span>
    </div>
  );
}
