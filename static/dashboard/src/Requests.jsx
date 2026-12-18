import React, { useState } from 'react';
import { openTicket } from './api.js';
import { describeStatus, isFinished, isOnLoan } from '../../../src/domain/requests.js';
import { ago, amount, sentence } from './format.js';


/** The buttons a person may use right now. The server checks every one again. */
function stepsFor(request, can) {
  const giver = can(request.donorId);
  const asker = can(request.storeId);
  if (isOnLoan(request)) return giver ? [['returnTransfer', 'Confirm return', 'primary']] : [];
  return {
    WAITING_FOR_STORE: giver ? [['acceptRequest', 'Accept', 'primary'], ['declineRequest', 'Decline']] : [],
    APPROVED: giver ? [['sendTransfer', 'Mark as sent', 'primary']] : [],
    SENT: asker ? [['receiveTransfer', 'Confirm receipt', 'primary']] : [],
  }[request.status] ?? [];
}

const DONE_TEXT = {
  acceptRequest: 'Accepted. The stock is reserved.',
  declineRequest: 'Declined. The next store is being asked.',
  sendTransfer: 'Marked as sent.',
  receiveTransfer: (r) => (isOnLoan(r) ? 'Receipt confirmed. It stays on loan until it is returned.' : 'Receipt confirmed and ticket closed.'),
  returnTransfer: 'Return confirmed and ticket closed.',
  splitRequest: (r) => `Split between ${r.requests.length} stores.`,
  cancelRequest: 'Request cancelled.',
  assignRequest: 'The store has been asked.',
};

function Assign({ request, stores, onAssign, busy }) {
  const [storeId, setStoreId] = useState('');
  return (
    <form className="inline-form" onSubmit={(e) => { e.preventDefault(); onAssign(storeId); }}>
      <label className="visually-hidden" htmlFor={`assign-${request.id}`}>Store to ask</label>
      <select id={`assign-${request.id}`} value={storeId} onChange={(e) => setStoreId(e.target.value)}>
        <option value="">Choose a store</option>
        {stores.filter((s) => s.id !== request.storeId && s.open).map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}
      </select>
      <button disabled={!storeId || busy}>Ask store</button>
    </form>
  );
}

export function Requests({ network, run, busy }) {
  const [showDone, setShowDone] = useState(false);
  const byId = new Map(network.stores.map((s) => [s.id, s]));
  const can = (id) => Boolean(byId.get(id)?.canAct);
  const rows = network.requests.filter((r) => showDone || !isFinished(r));
  const act = (name, payload) => run(name, payload, DONE_TEXT[name]);

  return (
    <section>
      <div className="section-head">
        <h2>Requests</h2>
        <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show finished</label>
      </div>
      {!rows.length && <p className="empty">No open requests. New ones appear here as soon as a store asks for help.</p>}
      <ul className="rows">
        {rows.map((r) => (
          <li key={r.id} className="row">
            <div className="row-main">
              <p className="row-title">{byId.get(r.storeId)?.area} needs {amount(r)}</p>
              <p className="row-meta">
                <button className="link" onClick={() => openTicket(r.issueKey)}>{r.issueKey}</button>
                {r.donorId && <span>{r.status === 'WAITING_FOR_STORE' ? 'Asked' : 'From'} {byId.get(r.donorId)?.area}, {r.distanceKm} km</span>}
                <span>{ago(r.createdAt)}</span>
              </p>
            </div>
            <span className={`status status-${isOnLoan(r) ? 'loan' : r.status.toLowerCase()}`}>{sentence(describeStatus(r))}</span>
            <div className="row-actions">
              {stepsFor(r, can).map(([name, text, look]) => (
                <button key={name} className={look} disabled={busy} onClick={() => act(name, { id: r.id })}>{text}</button>
              ))}
              {r.status === 'ESCALATED' && network.isHeadOffice && (
                <Assign request={r} stores={network.stores} busy={busy} onAssign={(storeId) => act('assignRequest', { id: r.id, storeId })} />
              )}
              {r.status === 'ESCALATED' && network.isHeadOffice && (
                <button disabled={busy} onClick={() => act('splitRequest', { id: r.id })}>Split between stores</button>
              )}
              {!isFinished(r) && !['SENT', 'RECEIVED'].includes(r.status) && can(r.storeId) && (
                <button className="subtle" disabled={busy} onClick={() => act('cancelRequest', { id: r.id })}>Cancel</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
