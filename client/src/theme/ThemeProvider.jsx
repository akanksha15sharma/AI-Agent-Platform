import { createContext, useContext, useEffect, useState } from 'react';
import { THEME_KEY, readTheme, validTheme, resolveTheme } from './themeLogic';

const ThemeContext = createContext(null);
function storedTheme() { try { return readTheme(window.localStorage); } catch { return 'system'; } }
export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(storedTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const resolved = resolveTheme(preference, systemDark);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const change = (event) => setSystemDark(event.matches);
    const sync = (event) => { if (event.key === THEME_KEY || event.key === null) setPreference(storedTheme()); };
    media.addEventListener('change', change); window.addEventListener('storage', sync);
    return () => { media.removeEventListener('change', change); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = resolved; document.documentElement.style.colorScheme = resolved; }, [resolved]);
  function setTheme(value) {
    const next = validTheme(value); setPreference(next);
    try { window.localStorage.setItem(THEME_KEY, next); } catch { /* In-memory preference still works when storage is blocked. */ }
  }
  return <ThemeContext.Provider value={{ preference, resolved, setTheme }}>{children}</ThemeContext.Provider>;
}
export const useTheme = () => useContext(ThemeContext);
