import { cn } from '../../utils/cn';
export default function IconButton({ label, className, children, ...props }) {
  return <button type="button" aria-label={label} className={cn('inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50', className)} {...props}>{children}</button>;
}
