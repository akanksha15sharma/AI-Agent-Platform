import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../utils/cn';

const variants = {
  primary: 'bg-accent text-on-accent shadow-sm hover:bg-accent-hover',
  secondary: 'border border-line-strong bg-surface text-body hover:bg-surface-muted',
  ghost: 'text-muted hover:bg-surface-muted hover:text-ink',
  danger: 'bg-danger text-on-danger hover:opacity-90',
};
const sizes = { sm: 'min-h-10 gap-1.5 px-3 text-sm', md: 'min-h-11 gap-2 px-4 text-sm' };
export default function Button({ to, variant = 'primary', size = 'md', className, children, disabled, loading, onClick, type = 'button', ...props }) {
  const blocked = disabled || loading;
  const classes = cn('inline-flex shrink-0 items-center justify-center rounded-xl font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent', 'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50', variants[variant], sizes[size], className);
  const content = <>{loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}{children}</>;
  if (to) return <Link to={to} className={classes} aria-disabled={blocked || undefined} tabIndex={blocked ? -1 : undefined} onClick={(event) => { if (blocked) event.preventDefault(); else onClick?.(event); }} {...props}>{content}</Link>;
  return <button type={type} className={classes} disabled={blocked} aria-busy={loading || undefined} onClick={onClick} {...props}>{content}</button>;
}
