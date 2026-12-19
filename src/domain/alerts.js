import { conflict, invalid } from './errors.js';
import { checkText } from './limits.js';

/** Sends an approved alert. Every store must confirm it. */
export function sendAlert(incident, { message, storeIds, by, at }) {
  if (incident.status === 'RESOLVED') throw conflict('This incident is already resolved.');
  if (incident.alert) throw conflict('An alert was already sent for this incident.');
  const text = checkText(message, 'alert message');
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

/** A food safety incident cannot be closed while stores are still silent. */
export function resolveIncident(incident, { by, at, note }) {
  if (incident.status === 'RESOLVED') throw conflict('This incident is already resolved.');
  if (incident.category === 'food-safety') {
    if (!incident.alert) throw conflict('Send the alert before closing a food safety incident.');
    const pending = storesPending(incident).length;
    if (pending) throw conflict(`${pending} store(s) have not confirmed the alert yet.`);
  }
  return { ...incident, status: 'RESOLVED', resolvedBy: by, resolvedAt: at, note, updatedAt: at };
}

/** A ready message for food safety, so head office can act in one click. */
export function suggestedAlert(incident, itemName) {
  if (incident.category !== 'food-safety' || !itemName) return '';
  const batch = incident.batch ? ` from batch ${incident.batch}` : '';
  return `Stop using ${itemName.toLowerCase()}${batch}. Keep it apart, label it "Do not use" and wait for head office.`;
}
