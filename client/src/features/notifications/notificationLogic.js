export const unreadLabel = (count) => count === null ? 'Notifications, unread count unavailable' : `Notifications, ${count} unread`;
export const unreadBadge = (count) => count > 99 ? '99+' : count > 0 ? String(count) : '';
export const validUnreadCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function startNotificationPolling({ refresh, onChange = refresh, initial = true }, environment = { win: window, doc: document, setTimer: setInterval, clearTimer: clearInterval }) {
  const { win, doc, setTimer, clearTimer } = environment;
  const visibleRefresh = () => { if (doc.visibilityState !== 'hidden') refresh(); };
  if (initial) visibleRefresh();
  const timer = setTimer(visibleRefresh, 30000);
  win.addEventListener('focus', visibleRefresh);
  doc.addEventListener('visibilitychange', visibleRefresh);
  win.addEventListener('notifications:changed', onChange);
  return () => { clearTimer(timer); win.removeEventListener('focus', visibleRefresh); doc.removeEventListener('visibilitychange', visibleRefresh); win.removeEventListener('notifications:changed', onChange); };
}
