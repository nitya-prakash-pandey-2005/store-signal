import React, { useMemo, useState } from 'react';
import { findItem } from '../../../src/domain/catalogue.js';
import { recallPack } from '../../../src/domain/recall.js';
import { suspectLots } from '../../../src/domain/trace.js';

/**
 * Two reports, one cause. Crosses the stores that reported a food-safety
 * problem with every lot they hold or received, and names the likely lot.
 * Opens a regulator recall pack for it as a sortable CSV.
 */
export function SuspectLots({ network }) {
  const now = Date.now();
  const { reportingStores, suspects } = useMemo(
    () => suspectLots({ reports: network.reports ?? [], stock: network.stock ?? [], requests: network.requests ?? [], now, limit: 3 }),
    [network.reports, network.stock, network.requests],
  );
  const [open, setOpen] = useState(null);
  const area = (id) => network.stores.find((s) => s.id === id)?.area ?? id;
  const pack = useMemo(() => {
    const lot = suspects.find((s) => s.lot === open);
    return lot ? recallPack({ itemKey: lot.itemKey, batch: lot.batch, stock: network.stock, requests: network.requests, stores: network.stores }) : null;
  }, [open, suspects, network.stock, network.requests, network.stores]);

  if (reportingStores.length < 2) return null;

  const download = () => {
    const name = `recall-${pack.itemKey}-${pack.batch}.csv`;
    const url = URL.createObjectURL(new Blob([`${pack.csv}\r\n`], { type: 'text/csv' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="suspect-lots">
      <div className="section-head">
        <h2 id="suspect-lots">Suspect lots</h2>
        <span className="row-meta">{reportingStores.length} stores reported food safety in the last 2 hours</span>
      </div>
      {!suspects.length && <p className="empty">No lot is shared by two of the reporting stores.</p>}
      {suspects.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Lot</th><th scope="col">Explains</th><th scope="col">Stores to warn</th><th scope="col">Why</th><th scope="col"><span className="visually-hidden">Recall pack</span></th></tr></thead>
            <tbody>
              {suspects.map((s, i) => (
                <tr key={s.lot}>
                  <th scope="row">{i === 0 && <strong>Most likely: </strong>}{findItem(s.itemKey)?.name ?? s.itemKey} {s.batch}</th>
                  <td>{s.explains.length} of {reportingStores.length}</td>
                  <td>{s.exposed.length}</td>
                  <td>{s.why}</td>
                  <td><button onClick={() => setOpen(open === s.lot ? null : s.lot)} aria-expanded={open === s.lot}>{open === s.lot ? 'Close' : 'Recall pack'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pack && (
        <div className="item-actions" style={{ display: "block" }}>
          <p><strong>{pack.product} {pack.batch}</strong> is at {pack.stores.length} stores and moved in {pack.moves.length} transfer{pack.moves.length === 1 ? '' : 's'}. {pack.ftl}.</p>
          {pack.stores.length > 0 && <p className="row-meta">Held at: {pack.stores.slice(0, 8).map(area).join(', ')}{pack.stores.length > 8 ? ` and ${pack.stores.length - 8} more` : ''}.</p>}
          <ul>{pack.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
          <button className="primary" onClick={download}>Download regulator CSV</button>
          <label className="row-meta" htmlFor="recall-csv">If the download is blocked, copy the file from here:</label>
          <textarea id="recall-csv" readOnly rows={4} value={`${pack.csv}\r\n\r\n${pack.holdersCsv}`} style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.75rem' }} />
          <p className="row-meta">{pack.disclaimer}</p>
        </div>
      )}
    </section>
  );
}
