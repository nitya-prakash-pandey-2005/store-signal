import React, { useCallback, useEffect, useState } from 'react';
import { call } from './api.js';
import { Balances } from './Balances.jsx';
import { ProblemForm, ShortageForm } from './Forms.jsx';
import { Incidents } from './Incidents.jsx';
import { NetworkMap } from './NetworkMap.jsx';
import { Requests } from './Requests.jsx';
import { Settings } from './Settings.jsx';
import { Setup } from './Setup.jsx';
import { StorePanel } from './StorePanel.jsx';
import { useNetwork } from './useNetwork.js';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Headline({ summary }) {
  const parts = [
    summary.openIncidents && [count(summary.openIncidents, 'chain-wide incident'), 'bad'],
    summary.unconfirmedAlerts && [`${count(summary.unconfirmedAlerts, 'store')} still to confirm an alert`, 'bad'],
    summary.escalated && [`${count(summary.escalated, 'request')} for head office to decide`, 'warn'],
    summary.waiting && [`${count(summary.waiting, 'request')} waiting for a store`, 'info'],
  ].filter(Boolean);
  if (!parts.length) return <p className="headline">All {summary.openStores} open stores are running without open issues.</p>;
  return <ul className="headline">{parts.map(([text, tone]) => <li key={text} className={`tone-${tone}`}>{text}</li>)}</ul>;
}

function Legend() {
  return (
    <ul className="legend">
      <li><i className="key key-incident" />In an incident</li>
      <li><i className="key key-escalated" />Needs a decision</li>
      <li><i className="key key-asking" />Asking for help</li>
      <li><i className="key key-ok" />No open issues</li>
      <li><i className="key key-closed" />Closed</li>
    </ul>
  );
}

const TABS = { requests: 'Requests', incidents: 'Incidents', store: 'Store', costs: 'Costs', settings: 'Settings' };

function Dashboard({ projectKey }) {
  const { network, notice, busy, run, dismiss } = useNetwork();
  const [tab, setTab] = useState('requests');
  const [storeId, setStoreId] = useState(null);
  const [form, setForm] = useState(null);

  if (!network) return <main className="app"><p className={notice ? 'notice notice-error' : 'empty'}>{notice?.text ?? 'Loading stores...'}</p></main>;

  const canAct = network.stores.some((s) => s.canAct);
  const submit = (name, text) => async (payload) => {
    if (await run(name, payload, text)) setForm(null);
  };
  const common = { network, run, busy };

  return (
    <main className="app">
      <header>
        <div><h1>Store Signal</h1><p className="row-meta">{count(network.summary.stores, 'store')}, tickets in {projectKey}</p></div>
        {canAct && (
          <div className="header-actions">
            <button onClick={() => setForm('problem')}>Report a problem</button>
            <button className="primary" onClick={() => setForm('shortage')}>Request help</button>
          </div>
        )}
      </header>
      <Headline summary={network.summary} />
      <div aria-live="polite">
        {notice && <p className={`notice notice-${notice.kind}`}>{notice.text} <button className="link" onClick={dismiss}>Dismiss</button></p>}
      </div>
      <div className="layout">
        <div className="map-side">
          <NetworkMap network={network} selected={tab === 'store' ? storeId : null} onSelect={(id) => { setStoreId(id); setTab('store'); }} />
          <Legend />
        </div>
        <div className="work-side">
          <nav className="tabs" aria-label="Views">
            {Object.entries(TABS).filter(([key]) => key !== 'settings' || network.isHeadOffice).map(([key, text]) => (
              <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>{text}</button>
            ))}
          </nav>
          {tab === 'requests' && <Requests {...common} />}
          {tab === 'incidents' && <Incidents {...common} />}
          {tab === 'store' && (
            <>
              <label className="store-picker">Store
                <select value={storeId ?? ''} onChange={(e) => setStoreId(e.target.value)}>
                  <option value="" disabled>Choose a store</option>
                  {network.stores.map((s) => <option key={s.id} value={s.id}>{s.area}</option>)}
                </select>
              </label>
              <StorePanel {...common} storeId={storeId} />
            </>
          )}
          {tab === 'costs' && <Balances network={network} />}
          {tab === 'settings' && <Settings run={run} busy={busy} />}
        </div>
      </div>
      {form === 'shortage' && <ShortageForm stores={network.stores} initialStore={storeId} busy={busy} onClose={() => setForm(null)} onSubmit={submit('reportShortage', (r) => `${r.issueKey} created.`)} />}
      {form === 'problem' && <ProblemForm stores={network.stores} initialStore={storeId} busy={busy} onClose={() => setForm(null)} onSubmit={submit('reportProblem', (r) => `${r.issueKey} created.`)} />}
    </main>
  );
}

export function App() {
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => call('getSetup').then(setSetup, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (error) return <main className="app"><p className="notice notice-error">{error}</p></main>;
  if (!setup) return <main className="app"><p className="empty">Loading...</p></main>;
  return setup.ready ? <Dashboard projectKey={setup.projectKey} /> : <Setup setup={setup} onReady={load} />;
}
