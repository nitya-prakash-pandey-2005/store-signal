import { forbidden } from './errors.js';

/** Head office can act for any store. A manager can act only for their own. */
export const canActFor = (actor, store) =>
  Boolean(actor?.isHeadOffice || (actor?.accountId && store?.managerAccountId === actor.accountId));

/** Head office is only the people listed in the settings. Everyone else is a manager or nobody. */
export const actorFrom = (accountId, settings) => ({
  accountId,
  isHeadOffice: Boolean(accountId) && (settings?.headOffice ?? []).includes(accountId),
});

export function requireStoreAccess(actor, store) {
  if (!canActFor(actor, store)) {
    throw forbidden(`Only the manager of ${store.name} or head office can do this.`);
  }
}

export function requireHeadOffice(actor) {
  if (!actor?.isHeadOffice) throw forbidden('Only head office can do this.');
}
