import { useRef } from 'react';
import Dialog from './Dialog';
import Button from './Button';
export default function ConfirmDialog({ open, title, description, onConfirm, onClose, pending, error, confirmLabel = 'Delete permanently' }) {
  const cancelRef = useRef(null);
  return <Dialog open={open} title={title} description={description} onClose={onClose} closeDisabled={pending} initialFocusRef={cancelRef} footer={<><button ref={cancelRef} type="button" disabled={pending} onClick={onClose} className="min-h-11 rounded-xl border border-line-strong px-4 text-sm font-semibold hover:bg-surface-muted disabled:opacity-50">Cancel</button><Button variant="danger" loading={pending} onClick={onConfirm}>{pending ? 'Deleting…' : confirmLabel}</Button></>}>
    <p className="text-sm text-muted">This action cannot be undone.</p>{error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
  </Dialog>;
}
