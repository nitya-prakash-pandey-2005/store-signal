import { findItem, matchItem } from '../domain/catalogue.js';
import { invalid, notFound } from '../domain/errors.js';
import { matchStore } from '../domain/parse.js';

/** Translates the names people use in chat into ids, then runs the real flow. */
export function createAssistant(ctx, { transfers }) {
  const { repository } = ctx;

  async function resolveStore(name) {
    const store = matchStore(name, await repository.list('store'));
    if (!store) throw notFound(`I could not find a store called "${name}".`);
    return store;
  }

  function resolveItem(name) {
    const item = findItem(name) ?? matchItem(name);
    if (!item) throw invalid(`"${name}" is not in the shared catalogue.`);
    return item;
  }

  async function findHelp({ store, item, quantity }) {
    const origin = await resolveStore(store);
    const { key, name, unit } = resolveItem(item);
    const request = { storeId: origin.id, itemKey: key, quantity: Number(quantity) || 1, declinedBy: [] };
    const { candidates, excluded } = await transfers.candidatesFor(request);
    return {
      item: name,
      unit,
      options: candidates.slice(0, 5).map((c) => ({
        store: c.name, spare: c.spare, distanceKm: c.distanceKm, coversAll: c.coversAll,
      })),
      onSafetyHold: excluded.filter((e) => e.reason === 'safety-hold').length,
    };
  }

  return { findHelp };
}
