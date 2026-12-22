import Resolver from '@forge/resolver';
import { isJiraAdmin, listIssueTypes, listProjects, searchUsers, userName } from '../adapters/jira.js';
import { actorFor, directory, findSettings, guides, hiring, incidents, maintenance, meetings, quick, repository, transfers } from '../container.js';
import { DomainError, forbidden, invalid } from '../domain/errors.js';
import { requireHeadOffice } from '../domain/policy.js';
import { createSetup } from '../services/setup.js';
import { addCloseCheck, createDemoProject } from '../adapters/demo.js';

const resolver = new Resolver();
const setup = createSetup({ repository, isJiraAdmin, createDemoProject, addCloseCheck });

const define = (name, run) =>
  resolver.define(name, async ({ payload = {}, context }) => {
    try {
      return { ok: true, data: await run(payload, context) };
    } catch (error) {
      // Forge needs this error to show its own sign-in screen.
      if (error?.name === 'NEEDS_AUTHENTICATION_ERR') throw error;
      if (error instanceof DomainError) return { ok: false, message: error.message };
      console.error(`${name} failed`, error);
      return { ok: false, message: 'Something went wrong. Please try again.' };
    }
  });

define('getSetup', async () => {
  const settings = await findSettings();
  const isAdmin = await isJiraAdmin();
  return { ready: Boolean(settings), projectKey: settings?.projectKey ?? null, isAdmin, projects: isAdmin && !settings ? await listProjects() : [] };
});
define('getIssueTypes', async ({ projectId }) => {
  if (!(await isJiraAdmin())) throw forbidden('Only a Jira admin can set up Store Signal.');
  return listIssueTypes(projectId);
});
define('saveSetup', (choice, { accountId }) => setup.save(choice, accountId));
define('loadSample', () => setup.loadSample());
define('createDemo', (_, { accountId }) => setup.createDemo(accountId));

/** Defines an endpoint that needs to know who is calling. */
const defineFor = (name, run) =>
  define(name, async (payload, { accountId }) => run(payload, await actorFor(accountId)));

defineFor('getOverview', (_, actor) => directory.overview(actor));
defineFor('reportShortage', (input, actor) => transfers.report({ ...input, issueKey: undefined }, actor));
defineFor('acceptRequest', ({ id }, actor) => transfers.accept(id, actor));
defineFor('declineRequest', ({ id, reason }, actor) => transfers.decline(id, actor, reason));
defineFor('sendTransfer', ({ id }, actor) => transfers.send(id, actor));
defineFor('receiveTransfer', ({ id }, actor) => transfers.confirmReceipt(id, actor));
defineFor('returnTransfer', ({ id }, actor) => transfers.confirmReturn(id, actor));
defineFor('cancelRequest', ({ id, reason }, actor) => transfers.cancel(id, actor, reason));
defineFor('splitRequest', ({ id }, actor) => transfers.split(id, actor));
defineFor('assignRequest', ({ id, storeId }, actor) => transfers.assign(id, storeId, actor));

defineFor('requestReplacement', ({ id }, actor) => incidents.requestReplacement(id, actor));
defineFor('reportProblem', (input, actor) => incidents.reportProblem({ ...input, issueKey: undefined }, actor));
defineFor('sendAlert', ({ id, message }, actor) => incidents.approveAlert(id, message, actor));
defineFor('confirmAlert', ({ id, storeId }, actor) => incidents.confirm(id, storeId, actor));
defineFor('resolveIncident', ({ id, note }, actor) => incidents.resolve(id, note, actor));
defineFor('resolveReport', ({ id }, actor) => incidents.resolveReport(id, actor));
defineFor('startQuickReport', (input, actor) => quick.start(input, actor));
defineFor('addQuickFile', (input, actor) => quick.addFile(input, actor));
defineFor('sendQuickReport', ({ issueKey }, actor) => quick.send(issueKey, actor));
defineFor('answerQuickReport', (input, actor) => quick.answer(input, actor));
defineFor('cancelQuickReport', ({ issueKey }, actor) => quick.cancel(issueKey, actor));
defineFor('getQuickReport', ({ issueKey }, actor) => quick.status(issueKey, actor));
defineFor('getGuides', () => guides.status());
defineFor('getSpaces', (_, actor) => guides.spaces(actor));
defineFor('startGuides', (input, actor) => guides.start(input, actor));
defineFor('addGuide', (input, actor) => guides.add(input, actor));
defineFor('bookService', (input, actor) => maintenance.book(input, actor));
defineFor('loadSampleServices', (_, actor) => maintenance.loadSample(actor));
defineFor('finishService', (input, actor) => maintenance.finish(input, actor));
defineFor('startHiring', (input, actor) => hiring.start(input, actor));
defineFor('planInterview', async ({ id, startsAt, accountId }, actor) => {
  if (!accountId) throw invalid('Choose who will do the interview.');
  return hiring.interview(id, { startsAt, interviewer: { accountId, name: await userName(accountId) } }, actor);
});
defineFor('decideHire', async ({ id, hired }, actor) => {
  const hire = await hiring.decide(id, hired === true, actor);
  if (hired !== true) await meetings.cancel('interview', id, actor);
  return hire;
});
defineFor('addToGoogle', (input, actor) => meetings.add(input, actor));
defineFor('finishTask', ({ id, key }, actor) => hiring.completeTask(id, key, actor));
defineFor('makeFirstWeekPlan', ({ id }, actor) => hiring.makePage(id, actor));
defineFor('completeHire', ({ id }, actor) => hiring.complete(id, actor));
defineFor('updateStock', ({ storeId, itemKey, ...count }, actor) => directory.updateStock(storeId, itemKey, count, actor));
defineFor('searchUsers', async ({ query }, actor) => {
  if (!actor.isHeadOffice && !(await directory.managesAnyStore(actor))) throw forbidden('Only managers can search for people.');
  return searchUsers(query);
});
defineFor('getHeadOffice', async (_, actor) => {
  requireHeadOffice(actor);
  const { headOffice, names = {} } = await findSettings();
  return Promise.all(headOffice.map(async (id) => ({ accountId: id, name: names[id] ?? (await userName(id)) })));
});
defineFor('addHeadOffice', async ({ accountId }, actor) => setup.addHeadOffice(accountId, await userName(accountId), actor));
defineFor('removeHeadOffice', ({ accountId }, actor) => setup.removeHeadOffice(accountId, actor));
defineFor('addStore', (input, actor) => directory.addStore(input, actor));
defineFor('setStoreOpen', ({ storeId, open }, actor) => directory.setOpen(storeId, open, actor));
defineFor('setManager', async ({ storeId, accountId }, actor) =>
  directory.setManager(storeId, accountId, accountId ? await userName(accountId) : null, actor));

/** The transfer, report or incident behind the ticket being viewed. */
define('getTicket', async (_, { accountId, extension }) => {
  const view = await directory.overview(await actorFor(accountId));
  const mine = (doc) => doc.issueKey === extension.issue.key;
  const report = view.reports.find(mine) ?? null;
  return {
    request: view.requests.find(mine) ?? null,
    incident: view.incidents.find(mine) ?? null,
    report,
    guide: await guides.forProblem((report ?? view.incidents.find(mine))?.category),
    reportIncident: view.incidents.find((i) => i.id === report?.incidentId) ?? null,
    help: report?.itemKey && report.status === 'OPEN' ? await incidents.nearbyHelp(report.storeId, report.itemKey) : [],
    isHeadOffice: view.isHeadOffice,
    stores: view.stores.map(({ id, name, canAct }) => ({ id, name, canAct })),
  };
});

export const handler = resolver.getDefinitions();
