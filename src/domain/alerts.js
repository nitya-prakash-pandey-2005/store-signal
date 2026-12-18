import { conflict, invalid } from './errors.js';

/** Sends an approved alert. Every store must confirm it. */
export function sendAlert(incident, { message, storeIds, by, at }) {
  if (incident.status === 'RESOLVED') throw conflict('This incident is already resolved.');
  if (incident.alert) throw conflict('An alert was already sent for this incident.');
  const text = message?.trim();
  if (!text) throw invalid('Write the alert message first.');
  return {
    ...incident,
    status: 'ALERTED',
    alert: { message: text, storeIds, approvedBy: by, sentAt: at, confirmations: {} },
    updatedAt: at,
  };
}
