import { Bell } from 'lucide-react';
import IconButton from '../ui/IconButton';
import Popover from '../ui/Popover';
import NotificationPanel from '../../features/notifications/NotificationPanel';
import { unreadBadge, unreadLabel } from '../../features/notifications/notificationLogic';
import { useNotificationCount } from '../../hooks/useNotificationCount';

export default function NotificationsMenu() {
  const { count, error, applyCount } = useNotificationCount();
  const badge = unreadBadge(count);
  return <Popover panelClassName="w-96 max-w-[calc(100vw-2rem)]" renderTrigger={({ open, toggle }) => <IconButton label={`${unreadLabel(count)}${error ? ', refresh unavailable' : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={toggle} className="relative" title={error ? 'Unread count could not refresh. Open notifications to retry.' : unreadLabel(count)}>
    <Bell className="h-5 w-5" aria-hidden="true" />
    {(badge || error) && <span aria-hidden="true" className={`absolute -right-1 -top-1 min-w-4 rounded-full px-1 text-center text-[10px] font-semibold leading-4 text-white ${error ? 'bg-amber-600' : 'bg-brand-600'}`}>{badge || '!'}</span>}
  </IconButton>}>
    {({ close }) => <NotificationPanel close={close} onCount={applyCount} />}
  </Popover>;
}
