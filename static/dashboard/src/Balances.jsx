import React from 'react';
import { dollars } from './format.js';

/** Estimated goods value between stores, from finished transfers only. */
export function Balances({ network }) {
  const rows = Object.entries(network.summary.balances).sort(([, a], [, b]) => b - a);
  const area = (id) => network.stores.find((s) => s.id === id)?.area ?? id;
  return (
    <section>
      <div className="section-head"><h2>Cost between stores</h2></div>
      {!rows.length && <p className="empty">No finished transfers yet. Costs appear after a store confirms receipt.</p>}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Store</th><th scope="col">Balance</th></tr></thead>
            <tbody>
              {rows.map(([id, value]) => (
                <tr key={id}><th scope="row">{area(id)}</th><td>{value > 0 ? `Is owed ${dollars(value)}` : `Owes ${dollars(-value)}`}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="row-meta">Estimated from the unit costs in the item catalogue.</p>
    </section>
  );
}
