import Card from '../../components/ui/Card';
import { cn } from '../../utils/cn';

const tones = {
  brand: 'bg-brand-50 text-accent',
  emerald: 'bg-success-soft text-success',
  sky: 'bg-info-soft text-info',
  amber: 'bg-warning-soft text-warning',
};

export default function StatCard({ icon: Icon, label, value, description, tone = 'brand' }) {
  return (
    <Card className="p-5 transition-shadow duration-200 hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', tones[tone])}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl tabular-nums">
        {value.toLocaleString('en-US')}
      </p>
      {description && <p className="mt-2 text-xs text-muted">{description}</p>}
    </Card>
  );
}
