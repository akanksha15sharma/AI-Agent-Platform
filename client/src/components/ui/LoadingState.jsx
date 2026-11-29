import { cn } from '../../utils/cn';
import Card from './Card';
export function Skeleton({ className }) { return <span aria-hidden="true" className={cn('skeleton block rounded-lg', className)} />; }
export default function LoadingState({ label = 'Loading', count = 3, compact = false }) {
  return <div role="status" aria-label={label} className="space-y-4"><span className="sr-only">{label}…</span>{compact ? <div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-5/6" /></div> : <div className={cn("grid gap-4 sm:grid-cols-2", count === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>{Array.from({ length: count }, (_, i) => <Card key={i} className="space-y-4 p-5"><Skeleton className="h-10 w-10" /><Skeleton className="h-5 w-3/4" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-5/6" /><Skeleton className="h-9 w-24" /></Card>)}</div>}</div>;
}
