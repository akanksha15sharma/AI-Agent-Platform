import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';
import IconButton from './IconButton';

export default function Dialog({ id, open, onClose, title, description, children, footer, className, initialFocusRef, closeDisabled = false, drawer = false }) {
  const ref = useRef(null), titleId = useId(), descriptionId = useId();
  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();
    initialFocusRef?.current?.focus();
    return () => { if (dialog.open) dialog.close(); document.body.style.overflow = previous; };
  }, [open, initialFocusRef]);
  if (!open) return null;
  return <dialog id={id} ref={ref} aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} onCancel={(event) => { event.preventDefault(); if (!closeDisabled) onClose(); }} onClick={(event) => {
    if (event.target !== event.currentTarget || closeDisabled) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
  }} className={cn('app-dialog overflow-y-auto border border-line bg-surface p-0 text-ink shadow-2xl', drawer ? 'drawer-dialog flex flex-col' : 'm-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl rounded-2xl', className)}>
    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6"><div className="min-w-0"><h2 id={titleId} className="text-lg font-semibold">{title}</h2>{description && <p id={descriptionId} className="mt-1 text-sm text-muted">{description}</p>}</div><IconButton label={`Close ${title}`} disabled={closeDisabled} onClick={onClose} className="-mr-2 -mt-1"><X className="h-5 w-5" aria-hidden="true" /></IconButton></div>
    <div className={drawer ? 'flex min-h-0 flex-1 flex-col' : 'space-y-5 p-5 sm:p-6'}>{children}</div>
    {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line bg-surface-muted/60 px-5 py-4 sm:px-6">{footer}</div>}
  </dialog>;
}
