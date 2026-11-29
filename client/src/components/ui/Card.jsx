import { cn } from '../../utils/cn';
export default function Card({ className, children, ...props }) {
  return <div className={cn('app-card', className)} {...props}>{children}</div>;
}
