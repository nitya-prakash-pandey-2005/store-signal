import { actorFor, assistant } from '../container.js';
import { DomainError } from '../domain/errors.js';

/** Runs one assistant step. Known problems become clear answers for the chat. */
const action = (run) => async (payload, context) => {
  try {
    const accountId = context?.accountId ?? context?.principal?.accountId;
    return { ok: true, ...(await run(payload ?? {}, await actorFor(accountId))) };
  } catch (error) {
    // Forge shows its own "Allow access" button for this one.
    if (error?.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
    if (error instanceof DomainError) return { ok: false, message: error.message };
    console.error('Action failed', error);
    return { ok: false, message: 'Something went wrong in Store Signal. Please try again.' };
  }
};

export const findNearbyHelp = action((input) => assistant.findHelp(input));
export const getNetworkStatus = action((input, actor) => assistant.networkStatus(actor));
export const findGuide = action((input) => assistant.findGuide(input));
export const getMyWork = action((input, actor) => assistant.getMyWork(actor));
export const checkStore = action((input, actor) => assistant.checkStore(input, actor));
export const bookMaintenance = action((input, actor) => assistant.bookMaintenance(input, actor));
export const reportShortage = action((input, actor) => assistant.reportShortage(input, actor));
export const reportProblem = action((input, actor) => assistant.reportProblem(input, actor));
export const replyToRequest = action((input, actor) => assistant.replyToRequest(input, actor));
export const confirmAlert = action((input, actor) => assistant.confirmAlert(input, actor));
export const startHiring = action((input, actor) => assistant.startHiring(input, actor));
export const updateStock = action((input, actor) => assistant.updateStock(input, actor));
export const finishMaintenance = action((input, actor) => assistant.finishMaintenance(input, actor));
export const getTicket = action((input, actor) => assistant.getTicket(input, actor));
export const requestReplacement = action((input, actor) => assistant.requestReplacement(input, actor));
export const settleRequest = action((input, actor) => assistant.settleRequest(input, actor));
export const sendAlert = action((input, actor) => assistant.sendAlert(input, actor));
export const closeProblem = action((input, actor) => assistant.closeProblem(input, actor));
export const getCalendar = action((input, actor) => assistant.getCalendar(input, actor));
export const planInterview = action((input, actor) => assistant.planInterview(input, actor));
export const finishOnboardingTask = action((input, actor) => assistant.finishOnboardingTask(input, actor));
export const getInsights = action((input, actor) => assistant.getInsights(input, actor));
export const publishReport = action((input, actor) => assistant.publishReport(input, actor));
export const addToCalendar = action((input, actor) => assistant.addToCalendar(input, actor));
