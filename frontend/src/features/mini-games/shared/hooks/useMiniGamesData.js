import { useEffect, useState } from 'react';
import { loadIplMiniGamesData } from '../data/loadIplMiniGamesData.js';

export function useMiniGamesData() {
  const [state, setState] = useState({ status: 'loading', meta: null, players: [], error: null });

  useEffect(() => {
    let cancelled = false;
    loadIplMiniGamesData()
      .then((json) => {
        if (cancelled) return;
        setState({
          status: 'ready',
          meta: json.meta || null,
          players: Array.isArray(json.players) ? json.players : [],
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({ status: 'error', meta: null, players: [], error: err?.message || 'Failed to load data' });
      });
    return () => { cancelled = true; };
  }, []);

  return state;
}

