export function enqueueToast(current, toast) {
  if (!toast || typeof toast.message !== 'string' || !toast.message.trim()) return current;
  const next = { ...toast, message: toast.message.trim().slice(0, 500), type: ['success', 'error', 'info'].includes(toast.type) ? toast.type : 'info' };
  if (current.some((item) => item.message === next.message && item.type === next.type)) return current;
  return [...current, next].slice(-3);
}
export function mutationFeedback(path, method) {
  if (path === '/notifications/read-all' && method === 'PATCH') return 'Notifications marked as read';
  if (/^\/notifications\/[^/]+$/.test(path) && method === 'DELETE') return 'Notification deleted';
  const root = path.split('/')[1];
  const labels = { agents: 'Agent', conversations: 'Conversation', workflows: 'Workflow' };
  if (!labels[root]) return null;
  const parts = path.split('/').filter(Boolean);
  if (parts.length > 2) return null;
  if (method === 'POST' && parts.length === 1) return `${labels[root]} created`;
  if (['PUT', 'PATCH'].includes(method) && parts.length === 2) return `${labels[root]} updated`;
  if (method === 'DELETE' && parts.length === 2) return `${labels[root]} deleted`;
  return null;
}
export function showToast(message, type = 'success') {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('ui:toast', { detail: { message, type } }));
}
