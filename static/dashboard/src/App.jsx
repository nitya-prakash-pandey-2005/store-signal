import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { buildQueue, countByLevel } from '../../../src/domain/queue.js';
import { call } from './api.js';
import { Balances } from './Balances.jsx';
import { ProblemForm, ShortageForm } from './Forms.jsx';
import { NetworkMap, levelsByStore } from './NetworkMap.jsx';
import { Queue } from './Queue.jsx';
import { Settings } from './Settings.jsx';
import { Setup } from './Setup.jsx';
import { SeverityBar } from './Severity.jsx';
import { Stores } from './Stores.jsx';
import { useNetwork } from './useNetwork.js';

const TABS = { work: 'Work queue', stores: 'Stores', costs: 'Costs', settings: 'Settings' };

function Dashboard({ projectKey }) {
  const { network, notice, busy, run, dismiss } = useNetwork();
  const [tab, setTab] = useState('work');
  const [level, setLevel] = useState(null);
  const [storeId, setStoreId] = useState(null);
  const [form, setForm] = useState(null);
  const queue = useMemo(() => (network ? buildQueue(network, Date.now()) : []), [network]);
  const storeLevels = useMemo(() => levelsByStore(queue), [queue]);

  if (!network) return <main className="app"><p className={notice ? 'notice notice-error' : 'empty'}>{notice?.text ?? 'Loading stores...'}</p></main>;

  const submit = (name) => async (payload) => {
    const created = await run(name, payload, (r) => `${r.issueKey} created with ${r.severity} severity.`);
    if (created) setForm(null);
  };
  const common = { network, run, busy };
  const openStore = (id) => {
    setStoreId(id);
    setTab('stores');
  };

  return (
    <>
      <header className="top">
        <div className="top-row">
          <div>
            <h1>Store Signal</h1>
            <p className="row-meta">{network.summary.openStores} of {network.summary.stores} stores open, tickets in {projectKey}</p>
          </div>
          {network.stores.some((s) => s.canAct) && (
            <div className="top-actions">
              <button onClick={() => setForm('problem')}>Report a problem</button>
              <button className="primary" onClick={() => setForm('shortage')}>Request help</button>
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
        {tab === 'work' && (
          <>
            <SeverityBar counts={countByLevel(queue)} selected={level} onSelect={setLevel} />
            <div className="layout">
              <div className="queue"><Queue queue={queue} level={level} {...common} /></div>
              <aside className="panel map-side" aria-label="Store map">
                <h2>Stores</h2>
                <NetworkMap network={network} storeLevels={storeLevels} onSelect={openStore} />
                <p className="row-meta">Lines show transfers between stores. Choose a store to open it.</p>
              </aside>
            </div>
          </>
        )}
        {tab === 'stores' && <Stores storeLevels={storeLevels} storeId={storeId} onSelect={setStoreId} {...common} />}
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
