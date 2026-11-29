import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { enqueueToast } from './toastLogic';
import IconButton from '../ui/IconButton';

const ToastContext = createContext(null);
function Toast({ toast, dismiss }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => { if (paused) return; const timer = setTimeout(() => dismiss(toast.id), toast.type === 'error' ? 8000 : 5000); return () => clearTimeout(timer); }, [paused, toast.id, toast.type, dismiss]);
  const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? CircleAlert : Info;
  return <div role={toast.type === 'error' ? 'alert' : 'status'} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }} className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-ink shadow-xl">
    <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${toast.type === 'error' ? 'text-danger' : toast.type === 'success' ? 'text-success' : 'text-info'}`} aria-hidden="true" /><p className="min-w-0 flex-1 break-words text-sm font-medium">{toast.message}</p><IconButton label="Dismiss message" onClick={() => dismiss(toast.id)} className="-mr-2 -mt-2"><X className="h-4 w-4" aria-hidden="true" /></IconButton>
  </div>;
}
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    const handler = (event) => setToasts((old) => enqueueToast(old, { ...event.detail, id: crypto.randomUUID() }));
    window.addEventListener('ui:toast', handler); return () => window.removeEventListener('ui:toast', handler);
  }, []);
  const dismiss = useCallback((id) => setToasts((old) => old.filter((toast) => toast.id !== id)), []);
  const push = (message, type = 'success') => setToasts((old) => enqueueToast(old, { message, type, id: crypto.randomUUID() }));
  return <ToastContext.Provider value={{ push }}>
    {children}<section aria-label="Status messages" className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] space-y-3 sm:left-auto sm:w-96">{toasts.map((toast) => <Toast key={toast.id} toast={toast} dismiss={dismiss} />)}</section>
  </ToastContext.Provider>;
}
export const useToast = () => useContext(ToastContext);
