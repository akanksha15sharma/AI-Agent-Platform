export const THEME_KEY = 'ai-agent-platform-theme';
export const validTheme = (value) => ['light', 'dark', 'system'].includes(value) ? value : 'system';
export const resolveTheme = (preference, systemDark) => validTheme(preference) === 'system' ? (systemDark ? 'dark' : 'light') : preference;
export function readTheme(storage) { try { return validTheme(storage.getItem(THEME_KEY)); } catch { return 'system'; } }
