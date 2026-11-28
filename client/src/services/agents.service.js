import { request } from './api';
export const listAgents = (signal) => request('/agents', { signal });
export const getAgent = (id, signal) => request(`/agents/${id}`, { signal });
export const saveAgent = (agent, id) => request(id ? `/agents/${id}` : '/agents', { method: id ? 'PUT' : 'POST', body: agent });
export const deleteAgent = (id) => request(`/agents/${id}`, { method: 'DELETE' });

export const chatWithAgent = (id, messages, signal) => request(`/agents/${id}/chat`, { method: 'POST', body: { messages }, signal });
