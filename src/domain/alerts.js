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

/** Records that a store has read the alert and acted on it. */
export function confirmAlert(incident, { storeId, by, at }) {
  if (!incident.alert) throw conflict('No alert was sent for this incident.');
  if (!incident.alert.storeIds.includes(storeId)) throw invalid('This alert was not sent to that store.');
  if (incident.alert.confirmations[storeId]) return incident;
  return {
    ...incident,
    updatedAt: at,
    alert: {
      ...incident.alert,
      confirmations: { ...incident.alert.confirmations, [storeId]: { by, at } },
    },
  };
}

export const storesPending = (incident) =>
  incident.alert?.storeIds.filter((id) => !incident.alert.confirmations[id]) ?? [];
