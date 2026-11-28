import { Bot, MessageSquareText, MessagesSquare, Zap } from 'lucide-react';
import StatCard from './StatCard';

export default function StatsGrid({ stats }) {
  const cards = [
    { label: 'Total agents', value: stats.totalAgents, icon: Bot, tone: 'brand' },
    { label: 'Active agents', value: stats.activeAgents, icon: Zap, tone: 'emerald' },
    { label: 'Total conversations', value: stats.totalConversations, icon: MessagesSquare, tone: 'sky' },
    { label: 'Saved messages', value: stats.totalMessages, icon: MessageSquareText, tone: 'amber', description: `${stats.userMessages.toLocaleString()} sent · ${stats.assistantMessages.toLocaleString()} AI replies` },
  ];

  return (
    <section aria-label="Overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard key={card.label} {...card} />
      ))}
    </section>
  );
}
