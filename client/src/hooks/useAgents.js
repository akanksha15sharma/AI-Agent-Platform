import { useEffect, useState } from 'react';
import { getAgent, listAgents } from '../services/agents.service';

export function useAgents(id) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, data: null, error: null });
    (id ? getAgent(id, controller.signal) : listAgents(controller.signal))
      .then((data) => { if (!controller.signal.aborted) setState({ loading: false, data, error: null }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ loading: false, data: null, error: error.message }); });
    return () => controller.abort();
  }, [id, attempt]);
  return { ...state, reload: () => setAttempt((value) => value + 1) };
}
