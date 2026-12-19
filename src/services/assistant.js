import { inMiles } from '../domain/geo.js';
import { storesPending, suggestedAlert } from '../domain/alerts.js';
import { briefing } from '../domain/briefing.js';
import { describeAmount, findItem, matchItem } from '../domain/catalogue.js';
import { conflict, invalid, notFound } from '../domain/errors.js';
import { agenda } from '../domain/calendar.js';
import { ONBOARDING, STAGE, STAGE_NAMES, tasksLeft } from '../domain/hiring.js';
import { insights } from '../domain/insights.js';
import { CATEGORIES } from '../domain/problems.js';
import { myWork } from '../domain/mywork.js';
import { matchStore } from '../domain/parse.js';
import { buildQueue, countByLevel } from '../domain/queue.js';
import { describeStatus, label } from '../domain/requests.js';
import { canActFor, requireHeadOffice, requireStoreAccess } from '../domain/policy.js';
import { MACHINES, isMachine, nextServiceAt, serviceState } from '../domain/maintenance.js';
import { SEVERITY } from '../domain/severity.js';

/** A time without a time zone could be hours wrong, so it is refused. */
function exactTime(value) {
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(String(value ?? '').trim())) throw invalid('Give the date and time with a time zone, for example 2027-01-15T09:00:00-06:00.');
  return Date.parse(value);
}

/** Translates the names people use in chat into ids, then runs the real flow. */
export function createAssistant(ctx, { transfers, incidents, directory, hiring, guides, maintenance, meetings, findPeople }) {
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

  async function byTicket(kind, ticket) {
    const key = String(ticket ?? '').trim().toUpperCase();
    const found = (await repository.list(kind)).find((doc) => doc.issueKey === key);
    if (!found) throw notFound(`Ticket ${key || '(missing)'} is not an active ${kind}.`);
    return found;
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
        store: c.name, spare: c.spare, distance: inMiles(c.distanceKm), coversAll: c.coversAll,
      })),
      onSafetyHold: excluded.filter((e) => e.reason === 'safety-hold').length,
    };
  }

  async function reportShortage({ store, item, quantity, neededBy, note, blocking }, actor) {
    const request = await transfers.report(
      {
        storeId: (await resolveStore(store)).id,
        itemKey: resolveItem(item).key,
        quantity: Number(quantity),
        neededBy,
        note,
        blocking: blocking === true,
      },
      actor,
    );
    const donor = request.donorId ? await ctx.store(request.donorId) : null;
    return {
      ticket: request.issueKey,
      severity: SEVERITY[request.severity].name,
      status: label(request.status),
      askedStore: donor?.name ?? null,
      distance: donor ? inMiles(request.distanceKm) : null,
    };
  }

  async function reportProblem({ store, category, item, batch, note, blocking }, actor) {
    const report = await incidents.reportProblem(
      {
        storeId: (await resolveStore(store)).id,
        category,
        itemKey: item ? resolveItem(item).key : undefined,
        batch,
        note,
        blocking: blocking === true,
      },
      actor,
    );
    return { ticket: report.issueKey, severity: SEVERITY[report.severity].name, partOfChainWideIncident: Boolean(report.incidentId) };
  }

  /** Moves a transfer forward. Each step checks that this person is allowed to do it. */
  async function replyToRequest({ ticket, decision, reason }, actor) {
    const steps = {
      accept: transfers.accept,
      decline: (id, who) => transfers.decline(id, who, reason),
      sent: transfers.send,
      received: transfers.confirmReceipt,
      returned: transfers.confirmReturn,
      cancel: (id, who) => transfers.cancel(id, who, reason),
    };
    const choice = String(decision ?? '').trim().toLowerCase();
    if (!Object.hasOwn(steps, choice)) {
      throw invalid('The decision must be accept, decline, sent, received, returned or cancel.');
    }
    const request = await byTicket('request', ticket);
    const next = await steps[choice](request.id, actor);
    return { ticket: next.issueKey, status: describeStatus(next) };
  }

  async function confirmAlert({ ticket, store }, actor) {
    const incident = await byTicket('incident', ticket);
    const next = await incidents.confirm(incident.id, (await resolveStore(store)).id, actor);
    return { ticket: next.issueKey, storesStillPending: storesPending(next).length };
  }

  async function updateStock({ store, item, quantity, batch }, actor) {
    const target = await resolveStore(store);
    const { key, name, unit } = resolveItem(item);
    const stock = await directory.updateStock(target.id, key, { quantity: Number(quantity), batch }, actor);
    return { store: target.name, item: name, quantity: stock.items[key].quantity, unit };
  }

  async function startHiring({ store, role, name }, actor) {
    const hire = await hiring.start(
      { storeId: (await resolveStore(store)).id, roleKey: resolveItem(role).key, name },
      actor,
    );
    return { ticket: hire.issueKey, nextStep: 'Plan the interview. Ask for the date, time and interviewer.' };
  }

  async function networkStatus(actor) {
    const view = await directory.overview(actor);
    const names = new Map(view.stores.map((s) => [s.id, s.name]));
    const levels = countByLevel(buildQueue(view, ctx.now()));
    return {
      openWorkBySeverity: levels,
      summary: { ...view.summary, balances: undefined },
      escalated: view.requests
        .filter((r) => r.status === 'ESCALATED')
        .slice(0, 10)
        .map((r) => ({ ticket: r.issueKey, store: names.get(r.storeId), item: r.itemKey, quantity: r.quantity })),
      incidents: view.incidents
        .filter((i) => i.status !== 'RESOLVED')
        .slice(0, 10)
        .map((i) => ({ ticket: i.issueKey, type: i.category, stores: i.storeIds.length, waitingForConfirmation: i.pending.length })),
    };
  }

  const findGuide = ({ question }) => guides.ask(question);

  /** The tasks and the day of the person who asks, for their role. A long list is cut, most serious first. */
  async function getMyWork(actor) {
    const view = await directory.overview(actor);
    const tasks = myWork(view, actor).sort((a, b) => (SEVERITY[a.severity]?.rank ?? 9) - (SEVERITY[b.severity]?.rank ?? 9));
    const mine = view.stores.filter((s) => canActFor({ ...actor, isHeadOffice: false }, s)).map((s) => s.area);
    return {
      role: actor.isHeadOffice ? 'Head office' : mine.length ? `Manager of ${mine.join(', ')}` : 'No store is linked to this person',
      tasks: tasks.slice(0, 10).map((t) => ({ ...t, severity: SEVERITY[t.severity]?.name })),
      moreTasks: Math.max(0, tasks.length - 10),
      today: briefing(view, actor, ctx.now()),
    };
  }

  /** Low stock, food on hold, open tickets and machine service for one store. */
  async function checkStore({ store: name }, actor) {
    const store = await resolveStore(name);
    requireStoreAccess(actor, store);
    const view = await directory.overview(actor);
    const { items } = view.stock.find((s) => s.storeId === store.id);
    const concerns = (d) => [d.storeId, d.donorId, ...(d.storeIds ?? [])].includes(store.id);
    const open = buildQueue(view, ctx.now()).filter(({ doc }) => concerns(doc));
    return {
      store: store.area,
      open: store.open,
      lowStock: Object.entries(items).filter(([, e]) => e.minimum > 0 && e.quantity < e.minimum).map(([key, e]) => ({ item: findItem(key)?.name, has: e.quantity, minimum: e.minimum, unit: findItem(key)?.unit })),
      openTickets: open.slice(0, 10).map(({ doc, severity }) => ({ ticket: doc.issueKey, severity: SEVERITY[severity].name })),
      machines: Object.entries(MACHINES).map(([key, m]) => {
        const s = view.services.find((x) => x.storeId === store.id && x.machine === key) ?? { machine: key };
        const next = s.booking?.startsAt ?? nextServiceAt(s);
        return { machine: m.name, state: serviceState(s, ctx.now()), lastService: s.lastAt ? new Date(s.lastAt).toISOString() : null, next: next ? new Date(next).toISOString() : null };
      }),
    };
  }

  async function bookMaintenance({ store, machine, startsAt, technician }, actor) {
    const { key } = resolveItem(machine);
    if (!isMachine(key)) throw invalid('Only a fryer, grill or receipt printer can be booked.');
    const time = exactTime(startsAt);
    const next = await maintenance.book({ storeId: (await resolveStore(store)).id, machine: key, startsAt: time, technician }, actor);
    return { ticket: next.issueKey, machine: MACHINES[key].name, startsAt: new Date(time).toISOString() };
  }

  async function finishMaintenance({ store, machine }, actor) {
    const { key } = resolveItem(machine);
    const next = await maintenance.finish({ storeId: (await resolveStore(store)).id, machine: key }, actor);
    return { ticket: next.issueKey, nextServiceDue: new Date(nextServiceAt(next)).toISOString() };
  }

  /** Everything known about one ticket, so a person does not have to read the whole history. */
  async function getTicket({ ticket }, actor) {
    const key = String(ticket ?? '').trim().toUpperCase();
    const view = await directory.overview(actor);
    const is = (doc) => doc.issueKey === key;
    const area = (id) => view.stores.find((s) => s.id === id)?.area ?? null;
    const request = view.requests.find(is);
    const yourSteps = myWork(view, actor).filter((t) => t.ticket === key).map((t) => t.step);
    if (request) {
      return {
        ticket: key, type: 'Request', severity: SEVERITY[request.severity].name, status: describeStatus(request), needs: describeAmount(request.itemKey, request.quantity),
        store: area(request.storeId), givingStore: area(request.donorId), note: request.note ?? null, yourSteps,
        history: request.history.slice(-8).map((h) => ({ status: label(h.status), at: new Date(h.at).toISOString(), note: h.note })),
      };
    }
    const report = view.reports.find(is);
    const incident = view.incidents.find(is) ?? view.incidents.find((i) => i.id === report?.incidentId);
    const problem = report ?? incident;
    if (problem) {
      return {
        ticket: key, type: report ? 'Problem' : 'Chain-wide incident', problem: CATEGORIES[problem.category].name, severity: SEVERITY[problem.severity].name, status: problem.status === 'RESOLVED' ? 'solved' : 'open',
        item: findItem(problem.itemKey)?.name ?? null, batch: problem.batch ?? null, store: area(report?.storeId), note: report?.note ?? null,
        chainWide: incident ? { ticket: incident.issueKey, stores: incident.storeIds.map(area), alert: incident.alert?.message ?? null, storesStillPending: incident.pending.length } : null,
        replacementTicket: report?.replacementKey ?? null, guide: await guides.forProblem(problem.category), yourSteps,
      };
    }
    const hire = view.hires.find(is);
    if (hire) {
      return { ticket: key, type: 'Hiring', candidate: hire.name, role: findItem(hire.roleKey).name, store: area(hire.storeId), stage: STAGE_NAMES[hire.stage], interview: hire.interview && { at: new Date(hire.interview.startsAt).toISOString(), with: hire.interview.interviewer.name }, tasksLeft: hire.stage === STAGE.ONBOARDING ? tasksLeft(hire).map((t) => t.name) : [], firstWeekPlan: hire.page ? { title: hire.page.title, url: hire.page.url } : null };
    }
    const service = view.services.find(is);
    if (service) return { ticket: key, type: 'Maintenance', machine: MACHINES[service.machine].name, store: area(service.storeId), state: serviceState(service, ctx.now()) };
    throw notFound(`Store Signal does not track ${key || 'that ticket'}, or you may not see it.`);
  }

  async function requestReplacement({ ticket }, actor) {
    const report = await byTicket('report', ticket);
    requireStoreAccess(actor, await ctx.store(report.storeId));
    const request = await incidents.requestReplacement(report.id, actor);
    return { ticket: request.issueKey, needs: describeAmount(request.itemKey, request.quantity), askedStore: request.donorId ? (await ctx.store(request.donorId)).name : null };
  }

  /** Head office settles a request that no store could cover: one store, or a split. */
  async function settleRequest({ ticket, store }, actor) {
    requireHeadOffice(actor);
    const request = await byTicket('request', ticket);
    if (store) {
      const next = await transfers.assign(request.id, (await resolveStore(store)).id, actor);
      return { ticket: next.issueKey, askedStore: (await ctx.store(next.donorId)).name };
    }
    const { requests: parts } = await transfers.split(request.id, actor);
    return { splitInto: await Promise.all(parts.map(async (p) => ({ ticket: p.issueKey, askedStore: (await ctx.store(p.donorId)).name, amount: describeAmount(p.itemKey, p.quantity) }))) };
  }

  /** Without a message this only returns the draft, so a person always sees the text first. */
  async function sendAlert({ ticket, message }, actor) {
    requireHeadOffice(actor);
    const incident = await byTicket('incident', ticket);
    const text = String(message ?? '').trim();
    if (!text) return { sent: false, draft: suggestedAlert(incident, findItem(incident.itemKey)?.name) || null, next: 'Show this draft. Send it only after the user agrees with the exact text.' };
    const next = await incidents.approveAlert(incident.id, text, actor);
    return { sent: true, ticket: next.issueKey, stores: next.alert.storeIds.length };
  }

  async function closeProblem({ ticket, note }, actor) {
    requireHeadOffice(actor);
    const key = String(ticket ?? '').trim().toUpperCase();
    const incident = (await repository.list('incident')).find((i) => i.issueKey === key);
    if (incident) {
      const next = await incidents.resolve(incident.id, note, actor);
      return { ticket: next.issueKey, closedReports: next.reportIds.length, reviewPage: next.review ?? null };
    }
    const next = await incidents.resolveReport((await byTicket('report', key)).id, actor);
    return { ticket: next.issueKey, closedReports: 1 };
  }

  /** Interviews and service visits, plus the machines that nobody looks after. */
  async function getCalendar({ store, days }, actor) {
    const view = await directory.overview(actor);
    const only = store ? (await resolveStore(store)).id : null;
    const until = ctx.now() + Math.min(Math.max(Number(days) || 14, 1), 90) * 86_400_000;
    const mine = (d) => !only || d.storeId === only;
    const states = view.services.filter(mine).map((s) => ({ s, state: serviceState(s, ctx.now()) }));
    const brief = ({ s, state }) => ({ store: view.stores.find((x) => x.id === s.storeId)?.area, machine: MACHINES[s.machine].name, state });
    return {
      events: agenda(view).filter((e) => mine(e) && e.startsAt <= until).slice(0, 20).map((e) => ({ title: e.title, store: e.where, at: new Date(e.startsAt).toISOString(), details: e.about, ticket: e.issueKey })),
      machinesToLookAt: states.filter(({ state }) => ['overdue', 'soon', 'to-confirm'].includes(state)).slice(0, 10).map(brief),
    };
  }

  async function hireByTicket(ticket) {
    return byTicket('hire', ticket);
  }

  async function planInterview({ ticket, startsAt, interviewer }, actor) {
    const hire = await hireByTicket(ticket);
    requireStoreAccess(actor, await ctx.store(hire.storeId));
    const time = exactTime(startsAt);
    const people = await findPeople(interviewer);
    const exact = people.filter((p) => p.name.toLowerCase() === String(interviewer).trim().toLowerCase());
    const [person, ...others] = exact.length ? exact : people;
    if (!person) throw notFound(`I could not find "${interviewer}" in Jira.`);
    if (others.length) return { planned: false, question: 'Which person do you mean?', options: [person, ...others].slice(0, 5).map((p) => p.name) };
    const next = await hiring.interview(hire.id, { startsAt: time, interviewer: person }, actor);
    return { planned: true, ticket: next.issueKey, candidate: next.name, startsAt: new Date(time).toISOString(), interviewer: person.name };
  }

  /** Chat cannot show the Google sign-in, so the person connects once on the Calendar page. */
  async function addToCalendar({ ticket, candidateEmail }, actor) {
    if (!(await meetings.isConnected())) throw conflict('Connect Google first: open Store Signal, go to Calendar and choose "Add to my calendar" on any event. After that, I can do it from here.');
    const key = String(ticket ?? '').trim().toUpperCase();
    const event = agenda(await directory.overview(actor)).find((e) => e.issueKey === key);
    if (!event) throw notFound(`${key || 'That ticket'} has no planned interview or service.`);
    const saved = await meetings.add({ kind: event.kind, id: event.id, guestEmail: candidateEmail }, actor);
    return { ticket: key, calendarEvent: saved.url, meetLink: saved.meetUrl, candidateInvited: saved.invited };
  }

  async function finishOnboardingTask({ ticket, task }, actor) {
    const hire = await hireByTicket(ticket);
    const words = String(task ?? '').toLowerCase();
    const found = ONBOARDING.filter((t) => t.key === words || t.name.toLowerCase().includes(words));
    if (!words || found.length !== 1) return { done: false, question: 'Which task is finished?', options: tasksLeft(hire).map((t) => t.name) };
    const next = await hiring.completeTask(hire.id, found[0].key, actor);
    return { done: true, ticket: next.issueKey, task: found[0].name, tasksLeft: tasksLeft(next).map((t) => t.name) };
  }

  async function getInsights({ days }, actor) {
    requireHeadOffice(actor);
    return insights(await directory.overview(actor), { now: ctx.now(), days: Math.min(Math.max(Number(days) || 30, 1), 90) });
  }

  async function publishReport({ days }, actor) {
    const facts = await getInsights({ days: days || 7 }, actor);
    const page = await guides.writeReport(facts);
    return { title: page.title, url: page.url, facts };
  }

  return {
    finishMaintenance, getTicket, requestReplacement, settleRequest, sendAlert, closeProblem, getCalendar, planInterview, addToCalendar, finishOnboardingTask, getInsights, publishReport,
    findGuide, getMyWork, checkStore, bookMaintenance, findHelp, reportShortage, reportProblem, replyToRequest, confirmAlert, updateStock, startHiring, networkStatus,
  };
}
