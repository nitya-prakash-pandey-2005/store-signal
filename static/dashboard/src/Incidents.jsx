import React, { useState } from 'react';
import { CATEGORIES } from '../../../src/domain/problems.js';
import { openTicket } from './api.js';
import { ago, itemName } from './format.js';

function draftAlert(incident) {
  if (incident.category !== 'food-safety') return '';
  const batch = incident.batch ? ` from batch ${incident.batch}` : '';
  return `Stop using ${itemName(incident.itemKey).toLowerCase()}${batch}. Keep it apart, label it "Do not use" and wait for head office.`;
}

function AlertForm({ incident, count, busy, onSend }) {
  const [message, setMessage] = useState(() => draftAlert(incident));
  return (
    <form className="alert-form" onSubmit={(e) => { e.preventDefault(); onSend(message); }}>
      <label htmlFor={`alert-${incident.id}`}>Alert message for all {count} open stores</label>
      <textarea id={`alert-${incident.id}`} rows="3" value={message} onChange={(e) => setMessage(e.target.value)} />
      <button className="primary" disabled={busy || !message.trim()}>Send alert to {count} stores</button>
    </form>
  );
}

function Confirmations({ incident, stores, busy, onConfirm }) {
  const total = incident.alert.storeIds.length;
  const done = total - incident.pending.length;
  const names = new Map(stores.map((s) => [s.id, s]));
  return (
    <div className="confirmations">
      <p>{incident.alert.message}</p>
      <progress max={total} value={done} aria-label="Stores that confirmed" />
      <p className="row-meta">{done} of {total} stores confirmed</p>
      {incident.pending.length > 0 && (
        <details>
          <summary>{incident.pending.length} stores still to confirm</summary>
          <ul className="chips">
            {incident.pending.map((id) => (
              <li key={id}>
                {names.get(id)?.canAct
                  ? <button disabled={busy} onClick={() => onConfirm(id)}>Confirm for {names.get(id).area}</button>
                  : <span>{names.get(id)?.area ?? id}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function Incidents({ network, run, busy }) {
  const open = network.incidents.filter((i) => i.status !== 'RESOLVED');
  const single = network.reports.filter((r) => r.status === 'OPEN' && !r.incidentId);
  const area = (id) => network.stores.find((s) => s.id === id)?.area ?? id;
  const openStores = network.stores.filter((s) => s.open).length;

  return (
    <section>
      <div className="section-head"><h2>Chain-wide incidents</h2></div>
      {!open.length && <p className="empty">No chain-wide incidents. Similar reports from different stores are joined here.</p>}
      {open.map((i) => (
        <article key={i.id} className="incident">
          <h3>{CATEGORIES[i.category].name}{i.itemKey ? `: ${itemName(i.itemKey)}` : ''}{i.batch ? `, batch ${i.batch}` : ''}</h3>
          <p className="row-meta">
            <button className="link" onClick={() => openTicket(i.issueKey)}>{i.issueKey}</button>
            <span>Reported by {i.storeIds.map(area).join(', ')}</span>
            <span>{ago(i.createdAt)}</span>
          </p>
          {i.alert
            ? <Confirmations incident={i} stores={network.stores} busy={busy} onConfirm={(storeId) => run('confirmAlert', { id: i.id, storeId }, `${area(storeId)} confirmed.`)} />
            : network.isHeadOffice
              ? <AlertForm incident={i} count={openStores} busy={busy} onSend={(message) => run('sendAlert', { id: i.id, message }, 'Alert sent.')} />
              : <p>Head office is reviewing this.</p>}
          {network.isHeadOffice && (i.category !== 'food-safety' || (i.alert && !i.pending.length)) && (
            <button disabled={busy} onClick={() => run('resolveIncident', { id: i.id }, 'Incident resolved.')}>Resolve incident</button>
          )}
        </article>
      ))}

      <div className="section-head"><h2>Single reports</h2></div>
      {!single.length && <p className="empty">No single reports are open.</p>}
      <ul className="rows">
        {single.map((r) => (
          <li key={r.id} className="row">
            <div className="row-main">
              <p className="row-title">{area(r.storeId)}: {CATEGORIES[r.category].name}{r.itemKey ? `, ${itemName(r.itemKey)}` : ''}</p>
              <p className="row-meta">
                <button className="link" onClick={() => openTicket(r.issueKey)}>{r.issueKey}</button>
                <span>{ago(r.createdAt)}</span>
              </p>
            </div>
            {network.isHeadOffice && <button disabled={busy} onClick={() => run('resolveReport', { id: r.id }, 'Report closed.')}>Close report</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
