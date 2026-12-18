import React, { useState } from 'react';
import { CATEGORIES } from '../../../src/domain/problems.js';
import { itemName } from './format.js';
import { WorkItem } from './WorkItem.jsx';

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

const title = (doc) =>
  `${CATEGORIES[doc.category].name}${doc.itemKey ? `: ${itemName(doc.itemKey).toLowerCase()}` : ''}${doc.batch ? `, batch ${doc.batch}` : ''}`;

/** A problem at several stores, with its alert and confirmations. */
export function IncidentCard({ item, network, run, busy, byId }) {
  const i = item.doc;
  const area = (id) => byId.get(id)?.area ?? id;
  const openStores = network.stores.filter((s) => s.open).length;
  const canResolve = network.isHeadOffice && (i.category !== 'food-safety' || (i.alert && !i.pending.length));
  return (
    <WorkItem item={item} title={title(i)} status={i.alert ? 'Alert sent' : 'Alert not sent'} detail={`Chain-wide: ${i.storeIds.map(area).join(', ')}`}>
      {i.alert && <Confirmations incident={i} stores={network.stores} busy={busy} onConfirm={(storeId) => run('confirmAlert', { id: i.id, storeId }, `${area(storeId)} confirmed.`)} />}
      {!i.alert && network.isHeadOffice && <AlertForm incident={i} count={openStores} busy={busy} onSend={(message) => run('sendAlert', { id: i.id, message }, 'Alert sent.')} />}
      {!i.alert && !network.isHeadOffice && <p className="row-meta">Head office is reviewing this.</p>}
      {canResolve && <div className="item-actions"><button disabled={busy} onClick={() => run('resolveIncident', { id: i.id }, 'Incident resolved.')}>Resolve incident</button></div>}
    </WorkItem>
  );
}

const problemName = ({ category, itemKey }) => {
  const type = CATEGORIES[category].name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  return itemKey ? `${type} problem with ${itemName(itemKey).toLowerCase()}` : `${type} problem`;
};

/** A problem that only one store has reported so far. */
export function ReportCard({ item, network, run, busy, byId }) {
  const r = item.doc;
  return (
    <WorkItem item={item} title={`${byId.get(r.storeId)?.area}: ${problemName(r)}`} status="Reported" detail={r.note}>
      {network.isHeadOffice && <div className="item-actions"><button disabled={busy} onClick={() => run('resolveReport', { id: r.id }, 'Report closed.')}>Mark as solved</button></div>}
    </WorkItem>
  );
}
