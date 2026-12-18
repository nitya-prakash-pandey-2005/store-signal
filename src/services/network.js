import { notFound } from '../domain/errors.js';
import { holdsFromReports } from '../domain/safety.js';

/** Account IDs to mention. Stores without a manager are skipped. */
export const managersOf = (stores) => [
  ...new Set(stores.map((s) => s?.managerAccountId).filter(Boolean)),
];

/** Loads the shared state that every flow needs. */
export function createContext({ repository, jira, now = Date.now, newId }) {
  const store = async (id) => {
    const found = await repository.get('store', id);
    if (!found) throw notFound(`Store "${id}" was not found.`);
    return found;
  };
  const load = async (kind, id) => {
    const found = await repository.get(kind, id);
    if (!found) throw notFound(`That ${kind} was not found.`);
    return found;
  };
  const stockByStore = async () =>
    Object.fromEntries((await repository.list('stock')).map((s) => [s.storeId, s]));
  const holds = async () => holdsFromReports(await repository.list('report'));
  return { repository, jira, now, newId, store, load, stockByStore, holds };
}
