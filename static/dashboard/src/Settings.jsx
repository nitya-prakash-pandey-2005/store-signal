import React, { useCallback, useEffect, useState } from 'react';
import { call } from './api.js';
import { Guides } from './Guides.jsx';
import { PersonPicker } from './PersonPicker.jsx';

function AddStore({ run, busy }) {
  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { area, lat, lon } = Object.fromEntries(new FormData(form));
    const added = await run('addStore', { area, lat: Number(lat), lon: Number(lon) }, (s) => `${s.name} added. Open it to record the first stock count.`);
    if (added) form.reset();
  };
  return (
    <form className="add-store" onSubmit={submit}>
      <label>Area name<input name="area" required maxLength="60" /></label>
      <label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" required /></label>
      <label>Longitude<input name="lon" type="number" step="any" min="-180" max="180" required /></label>
      <button className="primary" disabled={busy}>Add store</button>
    </form>
  );
}

export function Settings({ run, busy }) {
  const [people, setPeople] = useState([]);
  const [error, setError] = useState(null);
  const load = useCallback(() => call('getHeadOffice').then(setPeople, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const change = async (name, payload, text) => {
    await run(name, payload, text);
    await load();
  };

  return (
    <section>
      <div className="section-head"><h2>Add a store</h2></div>
      <p className="row-meta">Stores need a position so the app can find the nearest one. Copy it from any map.</p>
      <AddStore run={run} busy={busy} />
      <Guides />
      <div className="section-head section-gap"><h2>Head office</h2></div>
      <p className="row-meta">These people can act for every store and approve alerts.</p>
      {error && <p className="notice notice-error">{error}</p>}
      <ul className="rows">
        {people.map((p) => (
          <li key={p.accountId} className="row">
            <p className="row-title">{p.name}</p>
            {people.length > 1 && <button disabled={busy} onClick={() => change('removeHeadOffice', { accountId: p.accountId }, `${p.name} removed.`)}>Remove</button>}
          </li>
        ))}
      </ul>
      <PersonPicker label="Add someone" busy={busy} onPick={(p) => change('addHeadOffice', { accountId: p.accountId }, `${p.name} added to head office.`)} />
    </section>
  );
}
