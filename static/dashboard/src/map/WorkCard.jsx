import React from 'react';
import { describeStatus } from '../../../../src/domain/requests.js';
import { inMiles } from '../../../../src/domain/geo.js';
import { SEVERITY } from '../../../../src/domain/severity.js';
import { workTitle, workType } from '../../../../src/domain/storemap.js';
import { openTicket } from '../api.js';
import { deadline, elapsed, sentence } from '../format.js';
import { TYPES, TypeIcon } from './types.jsx';

function statusOf({ kind, doc }, areaOf) {
  if (kind === 'report') return 'Reported';
  if (kind === 'incident') return `${doc.storeIds.length} stores, ${doc.alert ? 'alert sent' : 'alert not sent'}`;
  if (!doc.donorId) return sentence(describeStatus(doc));
  return `${sentence(describeStatus(doc))}: ${areaOf(doc.donorId)}, ${inMiles(doc.distanceKm)}`;
}

function Details({ item, more, where, areaOf }) {
  const { doc, severity, due, overdue } = item;
  return (
    <>
      <h3>{workTitle(item)}</h3>
      <p className="card-where">{where}</p>
      <p className="tags"><span className={`tag tag-${severity}`}>{SEVERITY[severity].name}</span><span className="tag"><TypeIcon type={workType(item)} size={14} />{TYPES[workType(item)].name}</span></p>
      {doc.note && <p className="card-note">{doc.note}</p>}
      <dl>
        <div><dt>Open for</dt><dd>{elapsed(doc.createdAt)}</dd></div>
        {due && <div><dt>Deadline</dt><dd className={overdue ? 'overdue' : undefined}>{deadline(due)}</dd></div>}
        <div><dt>Now</dt><dd>{statusOf(item, areaOf)}</dd></div>
        <div><dt>Ticket</dt><dd><button className="link" onClick={() => openTicket(doc.issueKey)}>{doc.issueKey}</button></dd></div>
      </dl>
      {more > 0 && <p className="card-where">{more} more open at this store</p>}
    </>
  );
}

/** What is wrong at one store, or a list when several pins are joined. */
export function WorkCard({ ids, work, areaOf, fixed, box, onClose, onPick, onOpenStore, cardRef, style }) {
  const first = work.get(ids[0]);
  const same = ids.every((id) => work.get(id)?.[0] === first?.[0]);
  return (
    <div ref={cardRef} className={`card${fixed ? ' card-fixed' : ''}${box ? ' card-low' : ''}`} style={style} data-map-control={fixed || undefined} role="status">
      {!first && <><h3>{areaOf(ids[0])}</h3><p className="card-where">No open problems</p></>}
      {first && same && <Details item={first[0]} more={ids.length === 1 ? first.length - 1 : 0} where={ids.map(areaOf).join(', ')} areaOf={areaOf} />}
      {first && !same && (
        <>
          <h3>{ids.length} stores close together</h3>
          <ul>
            {ids.map((id) => {
              const [item] = work.get(id);
              return (
                <li key={id}>
                  <button onClick={() => onPick(id)}>
                    <span className={`round round-${item.severity}`}><TypeIcon type={workType(item)} size={14} /></span>
                    <span>{workTitle(item)}<small>{areaOf(id)}, {SEVERITY[item.severity].name}</small></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {fixed && ids.length === 1 && <button onClick={() => onOpenStore(ids[0])}>Open store</button>}
      {fixed && <button className="card-close" aria-label="Close" onClick={onClose}><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13" /></svg></button>}
    </div>
  );
}
