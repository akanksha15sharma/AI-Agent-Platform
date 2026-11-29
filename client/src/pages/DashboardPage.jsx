import LoadingState from '../components/ui/LoadingState';
import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useDashboard } from '../hooks/useDashboard';
import Button from '../components/ui/Button';
import RecentActivity from '../features/dashboard/RecentActivity';
import RecentAgents from '../features/dashboard/RecentAgents';
import StatsGrid from '../features/dashboard/StatsGrid';
import UsageCharts from '../features/dashboard/UsageCharts';
import WelcomeHeader from '../features/dashboard/WelcomeHeader';

export default function DashboardPage() {
  const { user } = useAuth();
  const [days, setDays] = useState(14);
  const { data, loading, error, reload } = useDashboard(days);
  return <div className="space-y-8">
    <WelcomeHeader user={user} />
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">Lifetime totals for your currently saved agents and conversations.</p><div className="flex items-center gap-3"><label className="text-sm text-muted">Chart period<select value={days} onChange={(event) => setDays(Number(event.target.value))} className="ml-2 rounded-lg border border-line-strong bg-surface px-2 py-2">{[7, 14, 30].map((value) => <option key={value} value={value}>Last {value} days</option>)}</select></label><Button variant="secondary" disabled={loading} onClick={reload}>Refresh</Button></div></div>
    {loading && <LoadingState label="Loading dashboard" count={4} />}
    {error && <div role="alert" className="space-y-3 rounded-xl border border-danger/25 bg-danger-soft p-5"><p className="text-danger">{error}</p><Button variant="secondary" onClick={reload}>Try again</Button></div>}
    {data && <>
      <StatsGrid stats={data.stats} />
      <UsageCharts points={data.usage} />
      <div className="grid gap-8 xl:grid-cols-3"><RecentAgents agents={data.recentAgents} className="xl:col-span-2" /><RecentActivity items={data.recentActivity} /></div>
      <p className="text-xs text-subtle">Updated {new Date(data.generatedAt).toLocaleString()}. Counts exclude failed requests and deleted conversations; they are not billing or token-usage metrics.</p>
    </>}
  </div>;
}
