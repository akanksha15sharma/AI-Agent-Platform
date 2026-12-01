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
  async function updateProfile(values) {
    const current = generation.current;
    let result;
    try { result = await request('/auth/profile', { method: 'PATCH', body: { ...values, expectedUserId: state.user?.id } }); }
    catch (error) { if (error.status === 401 && generation.current === current) window.dispatchEvent(new Event('auth:expired')); throw error; }
    if (!result?.user || typeof result.user.id !== 'string' || typeof result.user.name !== 'string' || typeof result.user.email !== 'string') throw new Error('The server returned an invalid profile. Refresh saved data before retrying.');
    // A late save must never restore an identity after logout or another login.
    if (generation.current === current) {
      generation.current += 1;
      setState((old) => old.user?.id === result.user.id ? { ...old, user: result.user } : old);
    }
    return result.user;
  }
  async function logout() {
    try { await request('/auth/logout', { method: 'POST' }); }
    catch (error) { if (error.status !== 401) throw error; }
    generation.current += 1;
    setState({ user: null, loading: false, error: null });
  }
  return <AuthContext.Provider value={{ ...state, authenticate, logout, restore, updateProfile }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
