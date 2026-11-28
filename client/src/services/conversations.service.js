import { request } from './api';
export const listConversations = (agentId, page = 1, signal) => request(`/conversations?${new URLSearchParams({ page, ...(agentId ? { agentId } : {}) })}`, { signal });
export const getConversation = (id, signal) => request(`/conversations/${id}`, { signal });
export const createConversation = (agentId, title) => request('/conversations', { method: 'POST', body: { agentId, ...(title?.trim() ? { title: title.trim() } : {}) } });
export const renameConversation = (id, title) => request(`/conversations/${id}`, { method: 'PATCH', body: { title } });
export const deleteConversation = (id) => request(`/conversations/${id}`, { method: 'DELETE' });
export const sendConversationMessage = (id, message, signal) => request(`/conversations/${id}/messages`, { method: 'POST', body: message, signal });
