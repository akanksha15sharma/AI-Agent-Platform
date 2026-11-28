import { request } from './api';
export const getUnreadCount = (signal) => request('/notifications/unread-count', { signal });
export const listNotifications = (page, signal) => request(`/notifications?page=${page}`, { signal });
async function mutate(path, method) {
  const result = await request(path, { method });
  window.dispatchEvent(new CustomEvent('notifications:changed', { detail: { unreadCount: result.unreadCount } }));
  return result;
}
export const readNotification = (id) => mutate(`/notifications/${id}/read`, 'PATCH');
export const readAllNotifications = () => mutate('/notifications/read-all', 'PATCH');
export const deleteNotification = (id) => mutate(`/notifications/${id}`, 'DELETE');
