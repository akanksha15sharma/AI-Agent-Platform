import { filterTemplates } from '../templates/templateCatalog.js';

export const SEARCH_GROUPS = [
  { key: 'agents', label: 'Agents' }, { key: 'conversations', label: 'Conversations' },
  { key: 'templates', label: 'Templates' }, { key: 'workflows', label: 'Workflows' },
];
export const normalizeSearch = (query) => query.trim().replace(/\s+/g, ' ');
export function templateSearchResults(query) {
  return filterTemplates(query).map((template) => ({ id: template.id, title: template.name, subtitle: template.description, href: `/explore?${new URLSearchParams({ preview: template.id })}` }));
}
export function flattenSearchGroups(groups) {
  return SEARCH_GROUPS.flatMap(({ key, label }) => (groups[key] || []).map((item) => ({ ...item, type: key, category: label, key: `${key}:${item.id}` })));
}
export function nextSearchIndex(index, direction, length) {
  if (!length) return -1;
  if (index < 0) return direction > 0 ? 0 : length - 1;
  return (index + direction + length) % length;
}

export function scheduleSearch(query, search, { success, error }, { delay = 300, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const controller = new AbortController();
  let active = true;
  const timer = setTimer(async () => {
    try { const data = await search(query, controller.signal); if (active && !controller.signal.aborted) success(data); }
    catch (caught) { if (active && !controller.signal.aborted && caught.name !== 'AbortError') error(caught); }
  }, delay);
  return () => { active = false; clearTimer(timer); controller.abort(); };
}
