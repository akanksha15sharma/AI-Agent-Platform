import { useAuth } from '../auth/AuthContext';
import { useAgents } from '../hooks/useAgents';
import AgentRequestState from '../features/agents/AgentRequestState';
import {
  TEMP_DASHBOARD_STATS,
  TEMP_RECENT_ACTIVITY,
} from '../data/temporaryData';
import RecentActivity from '../features/dashboard/RecentActivity';
import RecentAgents from '../features/dashboard/RecentAgents';
import StatsGrid from '../features/dashboard/StatsGrid';
import WelcomeHeader from '../features/dashboard/WelcomeHeader';

export default function DashboardPage() {
  const { user } = useAuth();
  const agents = useAgents();
  return (
    <div className="space-y-8">
      <WelcomeHeader user={user} />
      <StatsGrid stats={TEMP_DASHBOARD_STATS} />
      <div className="grid gap-8 xl:grid-cols-3">
        <div className="xl:col-span-2"><AgentRequestState {...agents} />{agents.data && <RecentAgents agents={agents.data.slice(0, 4)} />}</div>
        <RecentActivity items={TEMP_RECENT_ACTIVITY} />
      </div>
    </div>
  );
}
