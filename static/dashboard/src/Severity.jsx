import React from 'react';
import { LEVELS, SEVERITY } from '../../../src/domain/severity.js';

/** Each level has its own shape, so it never depends on color alone. */
export const SHAPES = {
  critical: <path d="M8 1 15 8 8 15 1 8Z" />,
  high: <path d="M8 2 15 14H1Z" />,
  medium: <rect x="2" y="2" width="12" height="12" rx="2" />,
  low: <circle cx="8" cy="8" r="6" />,
};

export const SeverityIcon = ({ level }) => (
  <svg className={`sev-icon sev-${level}`} viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">{SHAPES[level]}</svg>
);

/** Counts per level. Choosing one filters the queue. */
export function SeverityBar({ counts, selected, onSelect }) {
  return (
    <div className="sev-bar" role="group" aria-label="Filter by severity">
      {LEVELS.map((level) => {
        const { open, overdue } = counts[level];
        return (
          <button key={level} className={`sev-tile tile-${level}${open ? '' : ' tile-empty'}`} aria-pressed={selected === level} onClick={() => onSelect(selected === level ? null : level)}>
            <span className="tile-name"><SeverityIcon level={level} />{SEVERITY[level].name}</span>
            <span className="tile-count">{open}</span>
            <span className={overdue ? 'tile-note tile-overdue' : 'tile-note'}>{overdue ? `${overdue} overdue` : `Solve within ${SEVERITY[level].targetText}`}</span>
          </button>
        );
      })}
    </div>
  );
}
