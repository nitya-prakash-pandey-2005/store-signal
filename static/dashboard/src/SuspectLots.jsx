import React, { useMemo, useState } from 'react';
import { findItem } from '../../../src/domain/catalogue.js';
import { WINDOW_MS } from '../../../src/domain/incidents.js';
import { recallPack } from '../../../src/domain/recall.js';
import { suspectLots } from '../../../src/domain/trace.js';

const HOURS = WINDOW_MS / 3_600_000;

/** Saves text as a UTF-8 CSV file (with BOM, so Excel shows names correctly). */
function save(name, text) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text, '\r\n'], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Two reports, one cause. Crosses the stores that reported a food-safety
 * problem with every lot they hold or received, and names the likely lot.
 * Opens a regulator recall pack for it as sortable CSV files.
 */
export function SuspectLots({ network }) {
  const now = Date.now();
  const { reportingStores, suspects } = useMemo(
    () => suspectLots({ reports: network.reports ?? [], stock: network.stock ?? [], requests: network.requests ?? [], now, limit: 3 }),
    [network.reports, network.stock, network.requests],
  );
  const [open, setOpen] = useState(null);
  const stores = network.stores ?? [];
  const area = (id) => stores.find((s) => s.id === id)?.area ?? id;
  const list = (ids) => `${ids.slice(0, 8).map(area).join(', ')}${ids.length > 8 ? ` and ${ids.length - 8} more` : ''}`;
  // Built from the chosen lot itself, so a refresh that reorders the list keeps the pack open.
  const pack = useMemo(() => {
    if (!open) return null;
    const [itemKey, batch] = open.split('|');
    return recallPack({ itemKey, batch, stock: network.stock ?? [], requests: network.requests ?? [], stores });
  }, [open, network.stock, network.requests, stores]);

  if (reportingStores.length < 2) return null;

  const name = (s) => `${findItem(s.itemKey)?.name ?? s.itemKey} ${s.batch}`;
  const file = (kind) => `recall-${pack.itemKey}-${pack.batch}-${kind}.csv`;

  return (
    <section aria-labelledby="suspect-lots">
      <div className="section-head">
        <h2 id="suspect-lots">Suspect lots</h2>
        <span className="row-meta">{reportingStores.length} stores reported food safety in the last {HOURS} hours</span>
      </div>
      {!suspects.length && <p className="empty">No lot is shared by two of the reporting stores.</p>}
      {suspects.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Lot</th><th scope="col">Explains</th><th scope="col">Stores to warn</th><th scope="col">Why</th><th scope="col"><span className="visually-hidden">Recall pack</span></th></tr></thead>
            <tbody>
              {suspects.map((s, i) => (
                <tr key={s.lot}>
                  <th scope="row">{i === 0 && <strong>Most likely: </strong>}{name(s)}</th>
                  <td>{s.explains.length} of {reportingStores.length}</td>
                  <td>{s.exposed.length ? <>{s.exposed.length}: {list(s.exposed)}</> : 'None'}</td>
                  <td>{s.why}</td>
                  <td>
                    <button onClick={() => setOpen(open === s.lot ? null : s.lot)} aria-expanded={open === s.lot} aria-controls="recall-pack" aria-label={`${open === s.lot ? 'Close' : 'Open'} recall pack for ${name(s)}`}>
                      {open === s.lot ? 'Close' : 'Recall pack'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pack && (
        <div id="recall-pack" role="region" aria-labelledby="recall-pack-title" className="item-actions" style={{ display: 'block' }}>
          <h3 id="recall-pack-title">Recall pack: {pack.product} {pack.batch}</h3>
          <p>At {pack.stores.length} store{pack.stores.length === 1 ? '' : 's'}, moved in {pack.moves.length} transfer{pack.moves.length === 1 ? '' : 's'}. {pack.ftl}.</p>
          {pack.stores.length > 0 && <p className="row-meta">Held at: {list(pack.stores)}.</p>}
          <ul>{pack.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
          <p>
            <button className="primary" onClick={() => save(file('events'), pack.csv)}>Download shipping and receiving CSV</button>{' '}
            <button onClick={() => save(file('stores'), pack.holdersCsv)}>Download stores holding the lot</button>
          </p>
          <label className="row-meta" htmlFor="recall-events">If downloads are blocked, copy the shipping and receiving file:</label>
          <textarea id="recall-events" readOnly rows={3} value={pack.csv} style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.75rem' }} />
          <label className="row-meta" htmlFor="recall-stores">Stores holding the lot:</label>
          <textarea id="recall-stores" readOnly rows={3} value={pack.holdersCsv} style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.75rem' }} />
          <p className="row-meta">{pack.disclaimer}</p>
        </div>
      )}
    </section>
  );
}
