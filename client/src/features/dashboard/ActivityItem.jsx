import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { activityMeta } from './activityMeta';

export default function ActivityItem({ item }) {
  const { icon: Icon, style } = activityMeta[item.type] || activityMeta.update;

  return (
    <li className="flex gap-3 px-5 py-4">
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', style)}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm leading-relaxed text-muted">
          <Link to={item.href} className="font-medium text-ink hover:text-accent hover:underline">{item.agent}</Link> {item.message}
          {item.subject && <span className="block truncate text-xs text-muted">{item.subject}</span>}
        </p>
        <time dateTime={item.occurredAt} className="mt-0.5 block text-xs text-muted">{new Date(item.occurredAt).toLocaleString()}</time>
      </div>
    </li>
  );
}
