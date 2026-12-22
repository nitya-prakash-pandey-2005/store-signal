import React from 'react';
import { recentActivity } from '../../../src/domain/activity.js';
import { isOpen } from '../../../src/domain/hiring.js';
import { isLow, needsCount } from '../../../src/domain/inventory.js';
import { OPERATIONS, findOperation } from '../../../src/domain/operations.js';
import { openTicket } from './api.js';
import { ago } from './format.js';
import { Icon } from './icons.jsx';
import { StoreMap, mapHint } from './map/StoreMap.jsx';
import { SuspectLots } from './SuspectLots.jsx';

function Today({ network, queue, onQueue, onStores }) {
  const now = Date.now();
  const numbers = [
    ['Open requests', queue.filter((q) => q.kind === 'request').length, () => onQueue(null)],
    ['Transfers in progress', queue.filter(findOperation('transfers').matches).length, () => onQueue('transfers')],
    ['Stores low on stock', network.stock.filter(isLow).length, onStores],
    ['Stores not counted today', network.stock.filter((s) => needsCount(s, now)).length, onStores],
  ];
  return (
    <div className="today">
      {numbers.map(([name, value, open]) => (
        <button key={name} onClick={open}><span className="today-value">{value}</span><span>{name}</span></button>
      ))}
    </div>
  );
}

function Operation({ icon, name, about, count, unit, onOpen }) {
  return (
    <li>
      <button className="operation" onClick={onOpen}>
        <Icon name={icon} />
        <span className="operation-text"><strong>{name}</strong><span>{about}</span></span>
        <span className={count ? 'operation-count' : 'operation-count count-none'}>{count ? `${count} ${unit}` : 'None open'}</span>
      </button>
    </li>
  );
}

/** The everyday view. A banner appears only when something is critical. */
export function Home({ network, queue, storeLevels, onQueue, onCritical, onStores, onHiring, onStore }) {
  const critical = queue.filter((q) => q.severity === 'critical').length;
  const busyStores = storeLevels.size;
  const events = recentActivity(network);
  return (
    <>
      {critical > 0 && (
        <div className="banner" role="status">
          <p><strong>{critical} critical {critical === 1 ? 'problem needs' : 'problems need'} action now.</strong> Solve within 1 hour.</p>
          <button onClick={onCritical}>Open critical work</button>
        </div>
      )}
      <Today network={network} queue={queue} onQueue={onQueue} onStores={onStores} />
      {network.isHeadOffice && <SuspectLots network={network} />}
      <section aria-labelledby="operations">
        <h2 id="operations" className="block-title">Operations</h2>
        <ul className="operations">
          {OPERATIONS.map((o) => (
            <Operation key={o.key} icon={o.key} name={o.name} about={o.about} count={queue.filter(o.matches).length} unit="open" onOpen={() => onQueue(o.key)} />
          ))}
          <Operation icon="hiring" name="Hiring" about="Interviews and first days of new staff" count={network.hires.filter(isOpen).length} unit="open" onOpen={onHiring} />
          <Operation icon="directory" name="Store directory" about="Stock, manager and status of each store" count={network.stores.length} unit="stores" onOpen={onStores} />
        </ul>
      </section>
      <section className="panel map-panel" aria-labelledby="map-title">
        <div className="map-head">
          <div>
            <h2 id="map-title">All stores</h2>
            <p className="row-meta">{busyStores ? `${busyStores} of ${network.stores.length} stores need attention` : `All ${network.stores.length} stores are fine`}</p>
          </div>
          <p className="row-meta">{mapHint}</p>
        </div>
        <StoreMap network={network} queue={queue} onStore={onStore} />
      </section>
      <section className="panel activity" aria-labelledby="activity">
        <h2 id="activity">Latest activity</h2>
        {!events.length && <p className="empty">Nothing has happened yet. Requests and transfers appear here.</p>}
        <ul className="feed">
          {events.map((e) => (
            <li key={e.id}>
              <p>{e.text}</p>
              <p className="row-meta"><button className="link" onClick={() => openTicket(e.issueKey)}>{e.issueKey}</button><span>{ago(e.at)}</span></p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
