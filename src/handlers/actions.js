import { actorFor, assistant } from '../container.js';
import { DomainError } from '../domain/errors.js';

/** Runs one assistant step. Known problems become clear answers for the chat. */
const action = (run) => async (payload, context) => {
  try {
    const accountId = context?.accountId ?? context?.principal?.accountId;
    return { ok: true, ...(await run(payload, await actorFor(accountId))) };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, message: error.message };
    console.error('Action failed', error);
    return { ok: false, message: 'Something went wrong in Store Signal. Please try again.' };
  }
};

export const findNearbyHelp = action((input) => assistant.findHelp(input));
export const getNetworkStatus = action((input, actor) => assistant.networkStatus(actor));
export const reportShortage = action((input, actor) => assistant.reportShortage(input, actor));
export const reportProblem = action((input, actor) => assistant.reportProblem(input, actor));
export const replyToRequest = action((input, actor) => assistant.replyToRequest(input, actor));
export const confirmAlert = action((input, actor) => assistant.confirmAlert(input, actor));
export const startHiring = action((input, actor) => assistant.startHiring(input, actor));
export const updateStock = action((input, actor) => assistant.updateStock(input, actor));
