import { useEffect, useState } from 'react';
import { searchRecords } from '../services/search.service';
import { normalizeSearch, scheduleSearch, templateSearchResults } from '../features/search/searchLogic';

export function useGlobalSearch(rawQuery, enabled) {
  const query = normalizeSearch(rawQuery);
  const eligible = query.length >= 2 && query.length <= 100;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ query: '', data: null, loading: false, error: null });
  useEffect(() => {
    if (!enabled || !eligible) { setState({ query, data: null, loading: false, error: null }); return; }
    setState({ query, data: null, loading: true, error: null });
    return scheduleSearch(query, searchRecords, {
      success: (data) => setState({ query, data, loading: false, error: null }),
      error: (error) => setState({ query, data: null, loading: false, error: error.message }),
    });
  }, [query, enabled, eligible, attempt]);
  const current = enabled && eligible && state.query === query ? state : { data: null, error: null, loading: enabled && eligible };
  const templates = eligible ? templateSearchResults(query) : [];
  return {
    query, eligible, loading: enabled && eligible && (current.loading || (!current.data && !current.error)), error: current.error,
    groups: { ...(current.data?.groups || {}), templates: templates.slice(0, 5) },
    hasMore: { ...(current.data?.hasMore || {}), templates: templates.length > 5 },
    retry: () => setAttempt((value) => value + 1),
  };
}
