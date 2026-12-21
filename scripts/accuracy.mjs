/**
 * Measures how well Store Signal understands what store managers write.
 * The 50 messages in bench/messages.json were written with their right
 * answers before the app was run on them. The 20 in bench/fresh.json were
 * written after the rules were last changed, to check they are not just
 * fitted to the first 50.
 *
 *   node scripts/accuracy.mjs            text rules only, no key needed
 *   node scripts/accuracy.mjs --gemini   the full path, with GEMINI_API_KEY set
 *   add --fresh to run the 20 fresh messages
 *
 * A message counts as right only when every field the app would act on is
 * right, or when the app asks instead of acting on something it cannot know.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { mergeFacts, parseTicket, withMissing } from '../src/domain/parse.js';
import { createReader } from '../src/adapters/reader.js';
import { sampleStores } from '../src/data/sample.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../bench/${name}.json`, import.meta.url), 'utf8')).messages;
export const SETS = { messages: load('messages'), fresh: load('fresh') };

/** The same steps as understand() in src/services/intake.js, for a text message. */
export async function understandText(text, stores, reader) {
  const written = parseTicket(text, stores);
  const reading = reader && written.missing.length ? await reader.read({ text, photos: [] }) : null;
  return withMissing(mergeFacts(written, reading, stores));
}

/** Compares one answer with the right one. Returns the fields that are wrong. */
export function mistakes(want, got) {
  const acts = got.missing.length === 0 && !got.unclear;
  if (want.type === 'unclear') return acts ? ['acted on a message that is not a store problem'] : [];
  const wrong = [];
  if (got.type !== want.type) wrong.push(`type: ${got.type}`);
  else if (want.type === 'problem' && got.category !== want.category) wrong.push(`category: ${got.category ?? 'none'}`);
  const check = (field, wanted, found) => {
    if (wanted == null) return;
    if (found !== wanted) wrong.push(`${field}: ${found ?? 'not found'}`);
  };
  check('store', want.store, got.storeId);
  check('item', want.item, got.itemKey);
  if (want.type === 'problem') check('batch', want.batch, got.batch);
  if (want.type === 'shortage') check('quantity', want.quantity, got.quantity);
  // Acting on a store the message never named would send help to the wrong place.
  if (want.store == null && got.storeId) wrong.push(`store: guessed ${got.storeId}`);
  return wrong;
}

export async function runAccuracy({ reader, set = 'messages' } = {}) {
  const stores = sampleStores();
  const rows = [];
  for (const want of SETS[set]) {
    const got = await understandText(want.text, stores, reader);
    rows.push({ text: want.text, want, got, wrong: mistakes(want, got) });
  }
  const right = rows.filter((r) => !r.wrong.length).length;
  const food = rows.filter((r) => r.want.category === 'food-safety');
  const foodCaught = food.filter((r) => r.got.category === 'food-safety').length;
  const unclear = rows.filter((r) => r.want.type === 'unclear');
  return {
    total: rows.length,
    right,
    food: { total: food.length, caught: foodCaught },
    unclear: { total: unclear.length, held: unclear.filter((r) => !r.wrong.length).length },
    wrongAction: rows.filter((r) => r.wrong.length && r.got.missing.length === 0 && !r.got.unclear).length,
    rows,
  };
}

async function main() {
  const gemini = process.argv.includes('--gemini');
  if (gemini && !process.env.GEMINI_API_KEY) {
    console.error('Set GEMINI_API_KEY first, or run without --gemini.');
    process.exit(1);
  }
  const reader = gemini ? createReader({ fetch: globalThis.fetch }) : null;
  const set = process.argv.includes('--fresh') ? 'fresh' : 'messages';
  const r = await runAccuracy({ reader, set });
  const pct = (a, b) => `${Math.round((100 * a) / b)}%`;
  console.log(gemini ? 'Text rules, then Gemini when something is missing' : 'Text rules only (no AI)');
  console.log(`Right: ${r.right} of ${r.total} messages (${pct(r.right, r.total)}).`);
  console.log(`Food safety caught: ${r.food.caught} of ${r.food.total}.`);
  console.log(`Not a store problem, and nothing done: ${r.unclear.held} of ${r.unclear.total}.`);
  console.log(`Acted with a wrong detail: ${r.wrongAction}. Every other miss asks the manager a question instead.`);
  const misses = r.rows.filter((row) => row.wrong.length);
  if (misses.length) console.log('\nMisses:');
  for (const row of misses) console.log(`- "${row.text}"\n  ${row.wrong.join(', ')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
