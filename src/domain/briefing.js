import { agenda } from './calendar.js';
import { findItem } from './catalogue.js';
import { ONBOARDING, STAGE, tasksLeft } from './hiring.js';
import { MACHINES, serviceState } from './maintenance.js';
import { canActFor } from './policy.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MOST_ROWS = 5;
const MANAGER = ONBOARDING.find((t) => t.key === 'safety').who;

const shortItems = (stock) =>
  Object.entries(stock?.items ?? {})
    .filter(([, e]) => e.minimum > 0 && e.quantity < e.minimum)
    .map(([key, e]) => ({ item: findItem(key)?.name ?? key, has: e.quantity, minimum: e.minimum, unit: findItem(key)?.unit }));

/**
 * What matters today for one person. A manager hears only about their own store.
 * Head office gets the same facts as totals for the whole chain.
 */
export function briefing(view, actor, now) {
  const mine = view.stores.filter((s) => canActFor(actor, s));
  const ids = new Set(mine.map((s) => s.id));
  const area = (id) => mine.find((s) => s.id === id)?.area;
  const here = (doc) => ids.has(doc.storeId);

  const low = view.stock.filter(here).map((s) => ({ store: area(s.storeId), items: shortItems(s) })).filter((s) => s.items.length);
  const events = agenda(view)
    .filter((e) => here(e) && e.endsAt > now && e.startsAt < now + DAY_MS)
    .map((e) => ({ title: e.title, store: e.where, at: new Date(e.startsAt).toISOString(), ticket: e.issueKey }));
  const late = view.services.filter((s) => here(s) && serviceState(s, now) === 'overdue').map((s) => ({ store: area(s.storeId), machine: MACHINES[s.machine].name }));
  const joining = view.hires.filter((h) => here(h) && h.stage === STAGE.ONBOARDING);

  if (actor.isHeadOffice) {
    return {
      scope: 'All stores',
      storesBelowMinimum: low.length,
      lowestStores: low.sort((a, b) => b.items.length - a.items.length).slice(0, MOST_ROWS).map((s) => ({ store: s.store, items: s.items.map((i) => i.item) })),
      next24Hours: events.slice(0, MOST_ROWS),
      moreEvents: Math.max(0, events.length - MOST_ROWS),
      lateMachineServices: late.length,
      peopleInOnboarding: joining.length,
    };
  }
  return {
    scope: mine.length ? mine.map((s) => s.area).join(', ') : 'No store',
    lowStock: low.flatMap((s) => s.items.map((i) => ({ store: s.store, ...i }))),
    next24Hours: events,
    lateMachineServices: late,
    newStaff: joining.map((h) => ({
      name: h.name, role: findItem(h.roleKey).name, ticket: h.issueKey, page: h.page?.url ?? null,
      yourTasks: tasksLeft(h).filter((t) => t.who === MANAGER).map((t) => t.name),
      othersStillDo: tasksLeft(h).filter((t) => t.who !== MANAGER).map((t) => `${t.name} (${t.who})`),
    })),
  };
}
