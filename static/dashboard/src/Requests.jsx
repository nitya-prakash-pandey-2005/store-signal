import { inMiles } from '../../../src/domain/geo.js';
import React, { useState } from 'react';
import { describeStatus, isOnLoan } from '../../../src/domain/requests.js';
import { amount, sentence } from './format.js';
import { WorkItem } from './WorkItem.jsx';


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

/** One transfer in the queue, with the steps this person can take. */
export function RequestCard({ item, network, run, busy, byId }) {
  const r = item.doc;
  const can = (id) => Boolean(byId.get(id)?.canAct);
  const act = (name, payload) => run(name, payload, DONE_TEXT[name]);
  const steps = stepsFor(r, can);
  const decide = r.status === 'ESCALATED' && network.isHeadOffice;
  const cancellable = !['SENT', 'RECEIVED'].includes(r.status) && can(r.storeId);
  return (
    <WorkItem item={item} title={`${byId.get(r.storeId)?.area} needs ${amount(r)}`} status={sentence(describeStatus(r))}
      detail={r.donorId && `${r.status === 'WAITING_FOR_STORE' ? 'Asked' : 'From'} ${byId.get(r.donorId)?.area}, ${inMiles(r.distanceKm)} away`}>
      {(steps.length > 0 || decide || cancellable) && (
        <div className="item-actions">
          {steps.map(([name, text, look]) => (
            <button key={name} className={look} disabled={busy} onClick={() => act(name, { id: r.id })}>{text}</button>
          ))}
          {decide && (
            <>
              <button className="primary" disabled={busy} onClick={() => act('splitRequest', { id: r.id })}>Split between stores</button>
              <Assign request={r} stores={network.stores} busy={busy} onAssign={(storeId) => act('assignRequest', { id: r.id, storeId })} />
            </>
          )}
          {cancellable && <button className="subtle" disabled={busy} onClick={() => act('cancelRequest', { id: r.id })}>Cancel</button>}
        </div>
      )}
    </WorkItem>
  );
}
