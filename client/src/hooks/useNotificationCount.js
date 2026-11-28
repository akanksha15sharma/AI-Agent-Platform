import { useCallback, useEffect, useRef, useState } from 'react';
import { getUnreadCount } from '../services/notifications.service';
import { startNotificationPolling, validUnreadCount } from '../features/notifications/notificationLogic';

export function useNotificationCount() {
  const [state, setState] = useState({ count: null, loading: true, error: null });
  const controller = useRef(null);
  const applyCount = useCallback((count) => {
    if (!validUnreadCount(count)) return;
    controller.current?.abort();
    setState({ count, loading: false, error: null });
  }, []);
  const refresh = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    setState((old) => ({ ...old, loading: true }));
    try {
      const result = await getUnreadCount(current.signal);
      if (!validUnreadCount(result.unreadCount)) throw new Error('Unread count could not be read.');
      if (!current.signal.aborted) setState({ count: result.unreadCount, loading: false, error: null });
    } catch (error) { if (!current.signal.aborted) setState((old) => ({ ...old, loading: false, error: error.message })); }
  }, []);
  const changed = useCallback((event) => {
    if (validUnreadCount(event?.detail?.unreadCount)) applyCount(event.detail.unreadCount); else refresh();
  }, [applyCount, refresh]);
  useEffect(() => {
    const stop = startNotificationPolling({ refresh, onChange: changed });
    return () => { stop(); controller.current?.abort(); };
  }, [refresh, changed]);
  return { ...state, applyCount, refresh };
}
