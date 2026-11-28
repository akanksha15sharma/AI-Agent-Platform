import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, CheckCheck, CheckCircle2, CircleAlert, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import { listNotifications, readNotification, readAllNotifications, deleteNotification } from '../../services/notifications.service';
import { startNotificationPolling } from './notificationLogic';

const icons = { agent_created: Bot, workflow_completed: CheckCircle2, execution_failed: CircleAlert };
export default function NotificationPanel({ close, onCount }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => startNotificationPolling({ refresh, initial: false }), [refresh]);
  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, loading: true, error: null });
    listNotifications(page, controller.signal).then((data) => {
      if (!controller.signal.aborted) { setState({ data, loading: false, error: null }); onCount(data.unreadCount); }
    }).catch((err) => { if (!controller.signal.aborted) setState({ data: null, loading: false, error: err.message }); });
    return () => controller.abort();
  }, [page, attempt, onCount]);
  async function act(action, item) {
    if (busy || state.loading) return;
    setBusy(item?.id || 'all'); setError('');
    try {
      if (action === 'delete') await deleteNotification(item.id);
      else if (action === 'all') await readAllNotifications();
      else if (!item.readAt) await readNotification(item.id);
      if (!mounted.current) return;
      if (action === 'open') { close(); navigate(item.href); return; }
      if (action === 'delete' && state.data.items.length === 1 && page > 1) setPage((value) => value - 1);
      else refresh();
    } catch (err) { if (mounted.current) { setError(err.message); refresh(); } }
    finally { if (mounted.current) setBusy(null); }
  }
  return <section role="dialog" aria-label="Notifications" className="space-y-3">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 p-4"><div><h2 className="text-sm font-semibold">Notifications</h2>{state.data && <p className="mt-1 text-xs text-slate-500">{state.data.unreadCount} unread</p>}</div><Button size="sm" variant="ghost" disabled={Boolean(busy) || state.loading || !state.data?.unreadCount} onClick={() => act('all')}><CheckCheck className="h-4 w-4" aria-hidden="true" />Read all</Button></div>
    {state.loading && <p role="status" className="px-4 py-5 text-sm text-slate-500">Loading notifications…</p>}
    {state.error && <div role="alert" className="space-y-3 px-4 py-3"><p className="text-sm text-red-700">{state.error}</p><Button size="sm" variant="secondary" onClick={refresh}>Try again</Button></div>}
    {error && <p role="alert" className="px-4 text-sm text-red-700">{error}</p>}
    {state.data?.items.length === 0 && <div className="px-4 py-8 text-center"><p className="text-sm font-medium">No notifications on this page</p><p className="mt-1 text-xs text-slate-500">Agent creations and execution updates will appear here.</p></div>}
    <ol className="max-h-[55vh] divide-y divide-slate-100 overflow-y-auto">{state.data?.items.map((item) => {
      const Icon = icons[item.type] || CircleAlert;
      return <li key={item.id} className={`space-y-2 px-4 py-3 ${item.readAt ? '' : 'bg-brand-50/60'}`}>
        <div className="flex items-start gap-3"><Icon className={`mt-0.5 h-4 w-4 shrink-0 ${item.type === 'execution_failed' ? 'text-red-600' : 'text-brand-600'}`} aria-hidden="true" /><div className="min-w-0 flex-1"><button type="button" disabled={Boolean(busy)} onClick={() => act('open', item)} className="text-left text-sm font-semibold hover:text-brand-600 hover:underline">{item.title}</button><p className="mt-1 break-words text-xs leading-relaxed text-slate-600">{item.message}</p><time dateTime={item.createdAt} className="mt-1 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</time></div>{!item.readAt && <span className="mt-1 h-2 w-2 rounded-full bg-brand-600" aria-label="Unread" />}</div>
        <div className="flex justify-end gap-2">{!item.readAt && <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => act('read', item)}>Mark as read</Button>}<Button size="sm" variant="ghost" disabled={Boolean(busy)} aria-label={`Delete notification: ${item.title}`} onClick={() => act('delete', item)}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Delete</Button></div>
      </li>;
    })}</ol>
    {state.data && <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3"><Button size="sm" variant="ghost" disabled={Boolean(busy) || state.loading || page === 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span className="text-xs text-slate-500">Page {page}{busy ? ' · Updating…' : ''}</span><Button size="sm" variant="ghost" disabled={Boolean(busy) || state.loading || !state.data.hasMore} onClick={() => setPage((value) => value + 1)}>Next</Button></div>}
  </section>;
}
