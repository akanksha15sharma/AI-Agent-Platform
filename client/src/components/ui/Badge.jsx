import { cn } from '../../utils/cn';

const tones = {
  neutral: { wrap: 'bg-surface-muted text-muted ring-line', dot: 'bg-subtle' },
  success: { wrap: 'bg-success-soft text-success ring-success/20', dot: 'bg-success' },
  warning: { wrap: 'bg-warning-soft text-warning ring-warning/20', dot: 'bg-warning' },
};

export default function Badge({ tone = 'neutral', dot = false, children }) {
  const style = tones[tone] || tones.neutral;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        style.wrap,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} aria-hidden="true" />}
      {children}
    </span>
  );
}
