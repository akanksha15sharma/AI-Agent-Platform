import { request } from './api';
export const getDashboard = (days, signal) => request(`/dashboard?days=${days}`, { signal });
