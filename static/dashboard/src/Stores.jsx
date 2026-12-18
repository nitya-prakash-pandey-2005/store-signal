import React, { useState } from 'react';
import { SEVERITY } from '../../../src/domain/severity.js';
import { SeverityIcon } from './Severity.jsx';
import { StorePanel } from './StorePanel.jsx';

/** Every store with its worst open issue, next to the chosen store's details. */
export function Stores({ storeLevels, storeId, onSelect, ...common }) {
  const [query, setQuery] = useState('');
  const rank = (s) => (storeLevels.get(s.id) ? SEVERITY[storeLevels.get(s.id)].rank : 9);
  const stores = common.network.stores
    .filter((s) => s.area.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => rank(a) - rank(b) || a.area.localeCompare(b.area));
  return (
    <div className="stores">
      <div className="store-list">
        <label className="visually-hidden" htmlFor="store-search">Search stores</label>
        <input id="store-search" type="search" placeholder="Search stores" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {stores.map((s) => {
            const level = storeLevels.get(s.id);
            return (
              <li key={s.id}>
                <button aria-current={s.id === storeId ? 'true' : undefined} onClick={() => onSelect(s.id)}>
                  <span>{s.area}</span>
                  <span className="store-state">{!s.open ? 'Closed' : level ? <><SeverityIcon level={level} />{SEVERITY[level].name}</> : 'Clear'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {!stores.length && <p className="empty">No store has that name.</p>}
      </div>
      <div className="panel">
        {storeId ? <StorePanel storeId={storeId} {...common} /> : <p className="empty-state">Choose a store to see its stock, manager and status.</p>}
      </div>
    </div>
  );
}
