import React from 'react';
import { LEVELS, SEVERITY } from '../../../src/domain/severity.js';
import { IncidentCard, ReportCard } from './Incidents.jsx';
import { RequestCard } from './Requests.jsx';
import { SeverityIcon } from './Severity.jsx';

const CARDS = { incident: IncidentCard, report: ReportCard, request: RequestCard };

/** Open work, grouped by severity. */
export function Queue({ queue, level, operation, ...common }) {
  const byId = new Map(common.network.stores.map((s) => [s.id, s]));
  const levels = LEVELS.filter((l) => (!level || l === level) && queue.some((q) => q.severity === l));
  if (!levels.length) {
    return <p className="empty-state">{level ? `Nothing is open at ${SEVERITY[level].name.toLowerCase()} severity.` : operation ? 'Nothing is open for this operation.' : 'All stores are running without open issues.'}</p>;
  }
  return levels.map((l) => (
    <section key={l} className={`group group-${l}`} aria-labelledby={`group-${l}`}>
      <div className="group-head">
        <SeverityIcon level={l} />
        <h2 id={`group-${l}`}>{SEVERITY[l].name}</h2>
        <p>{SEVERITY[l].meaning}</p>
      </div>
      <ul>
        {queue.filter((q) => q.severity === l).map((q) => {
          const Card = CARDS[q.kind];
          return <Card key={q.doc.id} item={q} byId={byId} {...common} />;
        })}
      </ul>
    </section>
  ));
}
