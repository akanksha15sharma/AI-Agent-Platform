import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { request } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, loading: true, error: null });
  const generation = useRef(0);
  const restore = useCallback(async () => {
    const current = ++generation.current;
    setState({ user: null, loading: true, error: null });
    try {
      const { user } = await request('/auth/me');
      if (generation.current === current) setState({ user, loading: false, error: null });
    } catch (error) {
      if (generation.current === current) setState({ user: null, loading: false, error: error.status === 401 ? null : error.message });
    }
  }, []);
  useEffect(() => {
    const expired = () => { generation.current += 1; setState({ user: null, loading: false, error: null }); };
    window.addEventListener('auth:expired', expired);
    restore();
    return () => { generation.current += 1; window.removeEventListener('auth:expired', expired); };
  }, [restore]);
  async function authenticate(mode, credentials) {
    const { user } = await request(`/auth/${mode}`, { method: 'POST', body: credentials });
    generation.current += 1;
    setState({ user, loading: false, error: null });
  }
  async function logout() {
    try { await request('/auth/logout', { method: 'POST' }); }
    catch (error) { if (error.status !== 401) throw error; }
    generation.current += 1;
    setState({ user: null, loading: false, error: null });
  }
  return <AuthContext.Provider value={{ ...state, authenticate, logout, restore }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
