import { useEffect, useState } from 'react';
import { getDashboard } from '../services/dashboard.service';

export function useDashboard(days) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ data: null, loading: true, error: null });
  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, loading: true, error: null });
    getDashboard(days, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ data, loading: false, error: null }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ data: null, loading: false, error: error.message }); });
    return () => controller.abort();
  }, [days, attempt]);
  return { ...state, reload: () => setAttempt((value) => value + 1) };
}
