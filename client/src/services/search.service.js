import { request } from './api';
export const searchRecords = (query, signal) => request(`/search?${new URLSearchParams({ q: query })}`, { signal });
