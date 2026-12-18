import React, { useEffect, useState } from 'react';
import { CATALOGUE, withUnit } from '../../../src/domain/catalogue.js';
import { batchesOf, spareQuantity } from '../../../src/domain/inventory.js';
import { isHeld } from '../../../src/domain/safety.js';
import { PersonPicker } from './PersonPicker.jsx';

function Count({ entry, item, busy, canAct, onSave }) {
  const [value, setValue] = useState(String(entry.quantity));
  useEffect(() => setValue(String(entry.quantity)), [entry.quantity]);
  const changed = value !== '' && Number(value) !== entry.quantity;
  if (!canAct) return entry.quantity;
  return (
    <form className="count" onSubmit={(e) => { e.preventDefault(); onSave(Number(value)); }}>
      <input type="number" min="0" step="any" value={value} aria-label={`${item.name} quantity in ${item.unit}`} onChange={(e) => setValue(e.target.value)} />
      {changed && <button disabled={busy}>Save</button>}
    </form>
  );
}

export function StorePanel({ network, storeId, run, busy }) {
  const store = network.stores.find((s) => s.id === storeId);
  const stock = network.stock.find((s) => s.storeId === storeId);
  if (!store) return null;
  return (
    <section>
      <div className="section-head">
        <h2>{store.name}</h2>
        {store.canAct && (
          <button disabled={busy} onClick={() => run('setStoreOpen', { storeId, open: !store.open }, store.open ? 'Store marked as closed.' : 'Store marked as open.')}>
            {store.open ? 'Mark as closed' : 'Mark as open'}
          </button>
        )}
      </div>
      <p className="manager">
        Manager: {store.managerName ?? 'Not assigned'}
        {network.isHeadOffice && store.managerAccountId && (
          <button className="link" disabled={busy} onClick={() => run('setManager', { storeId, accountId: null }, 'Manager removed.')}>Remove</button>
        )}
      </p>
      {network.isHeadOffice && !store.managerAccountId && (
        <PersonPicker key={storeId} label="Assign a manager" busy={busy} onPick={(p) => run('setManager', { storeId, accountId: p.accountId }, `${p.name} now manages ${store.area}.`)} />
      )}
      {!store.open && <p className="empty">This store is closed, so it will not be asked to help.</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">Item</th><th scope="col">In store</th><th scope="col">Can share</th><th scope="col">Batch</th></tr></thead>
          <tbody>
            {CATALOGUE.filter((i) => stock?.items[i.key]).map((item) => {
              const entry = stock.items[item.key];
              const held = isHeld(network.holds, storeId, item.key, entry);
              return (
                <tr key={item.key}>
                  <th scope="row">{item.name}</th>
                  <td><Count entry={entry} item={item} busy={busy} canAct={store.canAct} onSave={(quantity) => run('updateStock', { storeId, itemKey: item.key, quantity }, `${item.name} updated.`)} /></td>
                  <td>{held ? <span className="status status-escalated">Safety hold</span> : withUnit(spareQuantity(entry), item.unit)}</td>
                  <td>{batchesOf(entry).join(', ') || 'None'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
