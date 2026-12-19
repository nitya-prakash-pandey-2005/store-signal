import { useCallback, useEffect, useState } from 'react';
import { call } from './api.js';

const REFRESH_MS = 30_000;

/** Loads the network, keeps it fresh and runs actions one at a time. */
export function useNetwork() {
  const [network, setNetwork] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setNetwork(await call('getOverview'));
    } catch (error) {
      setNotice({ kind: 'error', text: error.message });
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const run = useCallback(
    async (name, payload, done) => {
      setBusy(true);
      setNotice(null);
      try {
        const result = await call(name, payload);
        if (done) setNotice({ kind: 'success', text: typeof done === 'function' ? done(result) : done });
        return result;
      } catch (error) {
        setNotice({ kind: 'error', text: error.message });
        return null;
      } finally {
        await refresh();
        setBusy(false);
      }
    },
    [refresh],
  );

  return { network, notice, busy, run, refresh, dismiss: () => setNotice(null) };
}
