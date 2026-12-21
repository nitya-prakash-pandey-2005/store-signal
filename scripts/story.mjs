/**
 * Runs the beef story from the README on the 120 sample stores, with the real
 * services and in-memory storage. Every number in the README's "Measured"
 * section comes from here, and test/story.test.js fails if they drift.
 *
 *   node scripts/story.mjs
 */
import { pathToFileURL } from 'node:url';
import { createContext } from '../src/services/network.js';
import { createTransfers } from '../src/services/transfers.js';
import { createIncidents } from '../src/services/incidents.js';
import { rankDonors } from '../src/domain/matching.js';
import { inMiles } from '../src/domain/geo.js';
import { sampleStock, sampleStores } from '../src/data/sample.js';
import { fakeJira, memoryRepository } from '../test/support/memory.js';

const HOUR = 60 * 60 * 1000;
const headOffice = { accountId: 'hq', isHeadOffice: true };
const SOUR = { category: 'food-safety', itemKey: 'beef', batch: 'BE-203' };
/** The story's guides are not needed here, so every guide call does nothing. */
const noGuides = new Proxy({}, { get: () => async () => null });

async function sampleChain() {
  const repository = memoryRepository();
  let time = Date.UTC(2026, 11, 20, 23, 0);
  let id = 0;
  const ctx = createContext({ repository, jira: fakeJira(), now: () => time, newId: () => `id${++id}` });
  for (const store of sampleStores()) await repository.create('store', store.id, store);
  for (const stock of sampleStock()) await repository.create('stock', stock.storeId, stock);
  const transfers = createTransfers(ctx);
  const incidents = createIncidents(ctx, transfers, noGuides);
  return { ctx, repository, transfers, incidents, later: (ms) => (time += ms) };
}

/** Why the other stores were not asked. */
async function skippedStores(repository, ctx, storeId, itemKey, quantity) {
  const stores = await repository.list('store');
  const { excluded } = rankDonors({
    request: { storeId, itemKey, quantity, declinedBy: [] },
    stores,
    stockByStore: await ctx.stockByStore(),
    holds: await ctx.holds(),
  });
  const reasons = {};
  for (const { reason } of excluded) reasons[reason] = (reasons[reason] ?? 0) + 1;
  return { count: excluded.length, reasons };
}

export async function runStory() {
  const stores = sampleStores().length;
  const withBatch = sampleStock().filter((s) => s.items.beef.batch === SOUR.batch).length;

  // 1 and 2: two stores report the same batch within the 2 hour window.
  const chain = await sampleChain();
  const first = await chain.incidents.reportProblem({ storeId: 'lincoln-park', ...SOUR }, headOffice);
  chain.later(6 * 60 * 1000);
  const second = await chain.incidents.reportProblem({ storeId: 'wrigleyville', ...SOUR }, headOffice);
  const [incident] = await chain.repository.list('incident');

  // 3: the replacement for Lincoln Park, up to its usual minimum.
  const replacement = await chain.incidents.requestReplacement(first.id, headOffice);
  const skipped = await skippedStores(chain.repository, chain.ctx, 'lincoln-park', 'beef', replacement.quantity);

  // 4: the same second report, but 3 hours later, stays a single store problem.
  const late = await sampleChain();
  await late.incidents.reportProblem({ storeId: 'lincoln-park', ...SOUR }, headOffice);
  late.later(3 * HOUR);
  const lateSecond = await late.incidents.reportProblem({ storeId: 'wrigleyville', ...SOUR }, headOffice);

  // 5: a problem that is not about food needs 3 stores.
  const pay = await sampleChain();
  const card = { category: 'payment', note: 'Card readers stopped working' };
  const pays = [];
  for (const storeId of ['evanston', 'skokie', 'rogers-park']) {
    pays.push(await pay.incidents.reportProblem({ storeId, ...card }, headOffice));
    pay.later(10 * 60 * 1000);
  }

  return {
    stores,
    withBatch,
    first: { severity: first.severity, incident: Boolean(first.incidentId) },
    second: { severity: second.severity, incident: Boolean(second.incidentId), stores: incident?.storeIds.length ?? 0 },
    replacement: {
      donor: (await chain.ctx.store(replacement.donorId)).name.replace('Brightfork ', ''),
      quantity: replacement.quantity,
      distance: inMiles(replacement.distanceKm),
      skipped,
    },
    lateSecond: { incident: Boolean(lateSecond.incidentId) },
    payment: pays.map((p) => Boolean(p.incidentId)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = await runStory();
  const lines = [
    `Sample chain: ${r.stores} stores, ${r.withBatch} of them hold beef batch ${SOUR.batch}.`,
    `1. Lincoln Park reports sour beef: ${r.first.severity} ticket, chain-wide incident: ${r.first.incident ? 'yes' : 'no'}.`,
    `2. Wrigleyville reports the same batch 6 minutes later: incident with ${r.second.stores} stores: ${r.second.incident ? 'yes' : 'no'}.`,
    `3. Replacement for Lincoln Park: ${r.replacement.quantity} lb from ${r.replacement.donor}, ${r.replacement.distance} away.`,
    `   Stores not asked: ${r.replacement.skipped.count} (${Object.entries(r.replacement.skipped.reasons).map(([k, v]) => `${k} ${v}`).join(', ')}).`,
    `4. The same second report 3 hours later: incident: ${r.lateSecond.incident ? 'yes' : 'no'}.`,
    `5. Card readers down at 3 stores: incident after store 1, 2, 3: ${r.payment.map((x) => (x ? 'yes' : 'no')).join(', ')}.`,
  ];
  console.log(lines.join('\n'));
}
