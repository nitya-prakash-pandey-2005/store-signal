import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { OPERATIONS, findOperation } from '../../../src/domain/operations.js';
import { buildQueue, countByLevel } from '../../../src/domain/queue.js';
import { call } from './api.js';
import { Balances } from './Balances.jsx';
import { Calendar } from './Calendar.jsx';
import { ProblemForm, ShortageForm } from './Forms.jsx';
import { Hiring } from './Hiring.jsx';
import { Home } from './Home.jsx';
import { NetworkMap, levelsByStore } from './NetworkMap.jsx';
import { Queue } from './Queue.jsx';
import { QuickReport } from './QuickReport.jsx';
import { Settings } from './Settings.jsx';
import { Setup } from './Setup.jsx';
import { SeverityBar } from './Severity.jsx';
import { Stores } from './Stores.jsx';
import { useNetwork } from './useNetwork.js';

const TABS = { home: 'Home', work: 'Work queue', stores: 'Stores', hiring: 'Hiring', calendar: 'Calendar', costs: 'Costs', settings: 'Settings' };

function Dashboard({ projectKey }) {
  const { network, notice, busy, run, refresh, dismiss } = useNetwork();
  const [tab, setTab] = useState('home');
  const [level, setLevel] = useState(null);
  const [operation, setOperation] = useState('');
  const [storeId, setStoreId] = useState(null);
  const [form, setForm] = useState(null);
  const queue = useMemo(() => (network ? buildQueue(network, Date.now()) : []), [network]);
  const storeLevels = useMemo(() => levelsByStore(queue), [queue]);

  if (!network) return <main className="app"><p className={notice ? 'notice notice-error' : 'empty'}>{notice?.text ?? 'Loading stores...'}</p></main>;

  const submit = (name) => async (payload) => {
    const created = await run(name, payload, (r) => `${r.issueKey} created with ${r.severity} severity.`);
    if (created) setForm(null);
  };
  const mine = network.stores.filter((s) => s.canAct);
  const common = { network, run, busy };
  const openQueue = (nextOperation, nextLevel = null) => {
    setOperation(nextOperation ?? '');
    setLevel(nextLevel);
    setTab('work');
  };
  const shown = operation ? queue.filter(findOperation(operation).matches) : queue;
  const openStore = (id) => {
    setStoreId(id);
    setTab('stores');
  };

  return (
    <>
      <header className="top">
        <div className="top-row">
          <div>
            <h1><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 17 12 7l6 10" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="6" r="3.2" /><circle cx="5.5" cy="18" r="2.7" /><circle cx="18.5" cy="18" r="2.7" /></svg>Store Signal</h1>
            <p className="row-meta">{network.summary.openStores} of {network.summary.stores} stores open, tickets in {projectKey}</p>
          </div>
          {mine.length > 0 && (
            <div className="top-actions">
              <button onClick={() => setForm('problem')}>Problem form</button>
              <button onClick={() => setForm('shortage')}>Request form</button>
            </div>
          )}
        </div>
        <nav className="tabs" aria-label="Views">
          {Object.entries(TABS).filter(([key]) => key !== 'settings' || network.isHeadOffice).map(([key, text]) => (
            <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>{text}</button>
          ))}
        </nav>
      </header>
      <main className="app">
        <div aria-live="polite">
          {notice && <p className={`notice notice-${notice.kind}`}>{notice.text} <button className="link" onClick={dismiss}>Dismiss</button></p>}
        </div>
        {mine.length > 0 && <div hidden={tab !== 'home'}><QuickReport stores={mine} run={run} busy={busy} onChange={refresh} /></div>}
        {tab === 'home' && (
          <Home network={network} queue={queue} storeLevels={storeLevels} onQueue={openQueue} onCritical={() => openQueue(null, 'critical')} onStores={() => setTab('stores')} onHiring={() => setTab('hiring')} onStore={openStore} />
        )}
        {tab === 'work' && (
          <>
            <label className="operation-filter">Show
              <select value={operation} onChange={(e) => setOperation(e.target.value)}>
                <option value="">All operations</option>
                {OPERATIONS.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
              </select>
            </label>
            <SeverityBar counts={countByLevel(shown)} selected={level} onSelect={setLevel} />
            <div className="layout">
              <div className="queue"><Queue queue={shown} operation={operation} level={level} {...common} /></div>
              <aside className="panel map-side" aria-label="Store map">
                <h2>Stores</h2>
                <NetworkMap network={network} storeLevels={storeLevels} onSelect={openStore} />
                <p className="row-meta">Lines show transfers between stores. Choose a store to open it.</p>
              </aside>
            </div>
          </>
        )}
        {tab === 'stores' && <Stores storeLevels={storeLevels} storeId={storeId} onSelect={setStoreId} {...common} />}
        {tab === 'hiring' && <Hiring {...common} />}
        {tab === 'calendar' && <Calendar initialStore={storeId} {...common} />}
        {tab === 'costs' && <div className="panel narrow"><Balances network={network} /></div>}
        {tab === 'settings' && <div className="panel narrow"><Settings run={run} busy={busy} /></div>}
      </main>
      {form === 'shortage' && <ShortageForm stores={network.stores} initialStore={storeId} busy={busy} onClose={() => setForm(null)} onSubmit={submit('reportShortage')} />}
      {form === 'problem' && <ProblemForm stores={network.stores} initialStore={storeId} busy={busy} onClose={() => setForm(null)} onSubmit={submit('reportProblem')} />}
    </>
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
