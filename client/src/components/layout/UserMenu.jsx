import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, Settings } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Avatar from '../ui/Avatar';
import Popover from '../ui/Popover';
import { cn } from '../../utils/cn';

const itemClasses =
  'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-body transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent';

export default function UserMenu() {
  const { user, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    setPending(true); setError('');
    try { await logout(); }
    catch (err) { setError(err.message); setPending(false); }
  }
  return (
    <Popover
      panelClassName="w-60"
      renderTrigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Open user menu"
          className="flex items-center gap-2 rounded-lg p-1 pr-1.5 transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:pr-2"
        >
          <Avatar name={user.name} avatarVersion={user.avatarVersion} />
          <span className="hidden max-w-32 truncate text-sm font-medium text-ink xl:block">{user.name}</span>
          <ChevronDown
            className={cn(
              'hidden h-4 w-4 text-subtle transition-transform duration-150 sm:block',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
      )}
    >
      {({ close }) => (
        <div role="dialog" aria-label="Account menu">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <div className="p-1.5">
            <Link to="/settings" onClick={close} className={itemClasses}>
              <Settings className="h-4 w-4 text-subtle" aria-hidden="true" />
              Account settings
            </Link>
            <button
              type="button"
              disabled={pending}
              onClick={signOut}
              className={cn(itemClasses, pending && 'opacity-50')}
            >
              <LogOut className="h-4 w-4 text-subtle" aria-hidden="true" />
              {pending ? 'Signing out…' : 'Sign out'}
            </button>
            {error && <p role="alert" className="px-3 py-2 text-xs text-danger">{error}</p>}
          </div>
        </div>
      )}
    </Popover>
  );
}
