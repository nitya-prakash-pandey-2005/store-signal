import React, { useEffect, useId, useState } from 'react';
import { call } from './api.js';

/** Searches Jira users while typing. */
export function PersonPicker({ label, busy, onPick }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState([]);
  const [state, setState] = useState('idle');

  useEffect(() => {
    if (query.trim().length < 2) {
      setPeople([]);
      setState('idle');
      return undefined;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const found = await call('searchUsers', { query });
        if (!current) return;
        setPeople(found);
        setState(found.length ? 'idle' : 'none');
      } catch (error) {
        if (current) setState(error.message);
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="picker">
      <label htmlFor={id}>{label}</label>
      <input id={id} value={query} placeholder="Type a name" autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      {state === 'none' && <p className="row-meta">No one found with that name.</p>}
      {!['idle', 'none'].includes(state) && <p className="row-meta">{state}</p>}
      {people.length > 0 && (
        <ul className="chips">
          {people.map((p) => (
            <li key={p.accountId}><button type="button" disabled={busy} onClick={() => { setQuery(''); onPick(p); }}>{p.name}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
