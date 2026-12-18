import React from 'react';
import { openTicket } from './api.js';
import { ago, deadline } from './format.js';

/** The shared frame for everything in the queue. */
export function WorkItem({ item, title, status, detail, children }) {
  const { doc, due, overdue } = item;
  return (
    <li className="item">
      <div className="item-top">
        <h3>{title}</h3>
        <span className="status">{status}</span>
      </div>
      <p className="row-meta">
        <button className="link" onClick={() => openTicket(doc.issueKey)}>{doc.issueKey}</button>
        {detail && <span>{detail}</span>}
        <span>Opened {ago(doc.createdAt)}</span>
        {due && <span className={overdue ? 'overdue' : undefined}>{deadline(due)}</span>}
      </p>
      {children}
    </li>
  );
}
