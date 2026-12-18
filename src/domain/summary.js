import { storesPending } from './alerts.js';
import { balances } from './costs.js';
import { STATUS, isFinished } from './requests.js';

/** The head office view: what is stuck and where. */
export function summarise({ stores, requests, incidents }) {
  const active = requests.filter((r) => !isFinished(r));
  const openIncidents = incidents.filter((i) => i.status !== 'RESOLVED');
  return {
    stores: stores.length,
    openStores: stores.filter((s) => s.open).length,
    activeRequests: active.length,
    waiting: active.filter((r) => r.status === STATUS.WAITING).length,
    escalated: active.filter((r) => r.status === STATUS.ESCALATED).length,
    completed: requests.filter((r) => r.status === STATUS.RECEIVED).length,
    openIncidents: openIncidents.length,
    unconfirmedAlerts: openIncidents.reduce((n, i) => n + storesPending(i).length, 0),
    balances: balances(requests),
  };
}
