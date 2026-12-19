import React, { useEffect, useRef, useState } from 'react';
import { CATALOGUE, KINDS, findItem } from '../../../src/domain/catalogue.js';
import { CATEGORIES } from '../../../src/domain/problems.js';

const GROUPS = { [KINDS.STOCK]: 'Stock', [KINDS.EQUIPMENT]: 'Equipment', [KINDS.STAFF]: 'Staff', [KINDS.ORDERS]: 'Orders' };

function Dialog({ title, onClose, onSubmit, submitText, busy, children }) {
  const ref = useRef(null);
  useEffect(() => ref.current.showModal(), []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(Object.fromEntries(new FormData(e.target))); }}>
        <h2 id="dialog-title">{title}</h2>
        {children}
        <div className="dialog-actions">
          <button type="button" onClick={() => ref.current.close()}>Cancel</button>
          <button className="primary" disabled={busy}>{submitText}</button>
        </div>
      </form>
    </dialog>
  );
}

const StoreField = ({ stores, initial }) => (
  <label>Store
    <select name="storeId" required defaultValue={initial ?? ''}>
      <option value="" disabled>Choose a store</option>
      {stores.filter((s) => s.canAct).map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}
    </select>
  </label>
);

export function ShortageForm({ stores, initialStore, busy, onClose, onSubmit }) {
  const [itemKey, setItemKey] = useState('beef');
  return (
    <Dialog title="Request help" submitText="Create request" busy={busy} onClose={onClose}
      onSubmit={(f) => onSubmit({ ...f, blocking: f.blocking === 'on', quantity: Number(f.quantity), neededBy: f.neededBy || undefined })}>
      <StoreField stores={stores} initial={initialStore} />
      <label>What is needed
        <select name="itemKey" value={itemKey} onChange={(e) => setItemKey(e.target.value)}>
          {Object.entries(GROUPS).map(([kind, name]) => (
            <optgroup key={kind} label={name}>
              {CATALOGUE.filter((i) => i.kind === kind).map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <label>Quantity ({findItem(itemKey).unit})<input name="quantity" type="number" min="0.1" step="any" required /></label>
      <label>Needed by (optional)<input name="neededBy" placeholder="Today, 6 PM" /></label>
      <label className="check"><input type="checkbox" name="blocking" /> The store cannot serve customers because of this</label>
    </Dialog>
  );
}

export function ProblemForm({ stores, initialStore, busy, onClose, onSubmit }) {
  const [category, setCategory] = useState('food-safety');
  const food = category === 'food-safety';
  return (
    <Dialog title="Report a problem" submitText="Report problem" busy={busy} onClose={onClose}
      onSubmit={(f) => onSubmit({ ...f, blocking: f.blocking === 'on', itemKey: f.itemKey || undefined, batch: f.batch || undefined, note: f.note || undefined })}>
      <StoreField stores={stores} initial={initialStore} />
      <label>Type of problem
        <select name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
          {Object.entries(CATEGORIES).map(([key, c]) => <option key={key} value={key}>{c.name}</option>)}
        </select>
      </label>
      {food && <p className="callout">Stop using this food now and keep it apart from other stock.</p>}
      <label>Item {food ? '' : '(optional)'}
        <select name="itemKey" required={food} defaultValue="">
          <option value="" disabled={food}>{food ? 'Choose an item' : 'No item'}</option>
          {CATALOGUE.filter((i) => i.kind === (food ? KINDS.STOCK : i.kind)).map((i) => <option key={i.key} value={i.key}>{i.name}</option>)}
        </select>
      </label>
      {food && <label>Batch number (if you can see it)<input name="batch" maxLength="40" /></label>}
      <label>What happened (optional)<textarea name="note" rows="2" maxLength="1000" /></label>
      <label className="check"><input type="checkbox" name="blocking" /> The store cannot serve customers because of this</label>
    </Dialog>
  );
}
