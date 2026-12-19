import { CATEGORIES } from './problems.js';
import { ONBOARDING } from './hiring.js';
import { MACHINES } from './maintenance.js';
import { LEVELS, SEVERITY } from './severity.js';
import { stepsFor } from './steps.js';

/** The invented company behind the demo. No page describes a real business. */
export const HOME_TITLE = 'Brightfork Burgers store guides';

const levelOf = (category) => `${SEVERITY[CATEGORIES[category].severity].name}. Solve within ${SEVERITY[CATEGORIES[category].severity].targetText}.`;

/** Guides for problems use the same steps and levels as the app, so the two can never disagree. */
const problemGuide = (category, title, { signs, after, owner }) => ({
  key: category,
  category,
  title,
  sections: [
    { title: 'Severity', text: levelOf(category) },
    { title: 'Use this guide when', list: signs },
    { title: 'Do this first', steps: stepsFor(category) },
    { title: 'After that', steps: after },
    { title: 'Who owns it', text: owner },
  ],
});

/** What a new person learns on each of the first five shifts. */
export const FIRST_SHIFTS = Object.freeze({
  cook: ['Store tour, hygiene and safety rules', 'Watch the grill and fryer with a senior', 'Cook with a senior next to you', 'Work one station at a quiet time', 'Work a busy shift, then talk with the manager'],
  cashier: ['Store tour, hygiene and safety rules', 'Watch the till with a senior', 'Take orders with a senior next to you', 'Work alone at a quiet time', 'Work a busy shift, then talk with the manager'],
  helper: ['Store tour, hygiene and safety rules', 'Learn cleaning, storage and food dates with a senior', 'Prepare buns, lettuce and tomatoes with a senior next to you', 'Run one preparation station at a quiet time', 'Work a busy shift, then talk with the manager'],
});

/** Guides a new person should read first, for each role. */
export const FIRST_READING = Object.freeze({
  cook: ['daily', 'food-safety', 'equipment'],
  cashier: ['daily', 'payment', 'pos-it', 'complaint'],
  helper: ['daily', 'food-safety'],
});

/** Company pages for Confluence. A section has a text, a list, numbered steps or a table. */
export const GUIDES = Object.freeze([
  {
    key: 'company', title: 'About the company and who does what',
    sections: [
      { title: 'The company', text: 'Brightfork Burgers runs 120 burger stores around Chicago. Every store uses the same menu, the same machines and the same POS.' },
      { title: 'Who does what', table: [['Role', 'Job'], ['Store manager', 'Runs one store. Reports problems and replies to other stores.'], ['Head office operations', 'Approves chain-wide alerts and settles requests that no store can cover.'], ['Quality team', 'Decides if food is safe and when a batch may be used again.'], ['IT team', 'Looks after the POS, payments, printers and tablets.'], ['People team', 'Plans hiring, documents and training.']] },
      { title: 'One rule for every problem', text: 'Report it in Store Signal first. A photo or a voice note is enough.' },
    ],
  },
  problemGuide('food-safety', 'Unsafe or spoiled food', {
    signs: ['Food smells sour or looks green, slimy or mouldy.', 'A pack is open, swollen or past its date.', 'A fridge was warm and nobody knows for how long.'],
    after: ['Take a photo that shows the food and the batch number.', 'Send it in Store Signal. The app stops other stores from sharing that batch.', 'Ask for a replacement from the store that the app suggests.', 'Clean the shelf, the tools and your hands before you use new food.', 'Wait for the quality team before you throw the food away.'],
    owner: 'Quality team. Only head office can send a chain-wide alert.',
  }),
  problemGuide('equipment', 'Broken kitchen equipment', {
    signs: ['A fryer, grill or fridge does not heat or cool.', 'A machine leaks, smells of burning or makes a new noise.'],
    after: ['Report it with a photo of the machine and its label.', 'Ask a nearby store to lend a machine if you cannot serve customers.', 'Book a repair on the Calendar page.', 'Only a trained technician may open a machine.'],
    owner: 'Store manager, with the service company.',
  }),
  problemGuide('pos-it', 'POS or internet is down', {
    signs: ['The till does not start or does not save orders.', 'The kitchen printer does not print.', 'The store has no internet.'],
    after: ['Keep paper bills together and number them.', 'Enter the paper bills when the POS works again.', 'Count the cash drawer with a second person.'],
    owner: 'IT team.',
  }),
  problemGuide('payment', 'Card payments fail', {
    signs: ['The card reader shows an error.', 'A customer was charged twice.'],
    after: ['Put a "Cash only" sign at the door and the till.', 'Write down the time and amount of each failed payment.', 'Never write down a card number.'],
    owner: 'IT team.',
  }),
  problemGuide('online-orders', 'Online orders are not arriving', {
    signs: ['The tablet is quiet at a busy time.', 'Drivers arrive for orders you did not get.'],
    after: ['Move orders to a nearby store if you cannot keep up.', 'Pause the store in the delivery app if waiting times pass 45 minutes.'],
    owner: 'Head office operations.',
  }),
  problemGuide('supply', 'Late, short or damaged deliveries', {
    signs: ['A delivery is more than one hour late.', 'Items are missing, warm or damaged.'],
    after: ['Write what is missing on the delivery note.', 'Report it, so head office can see if other stores have the same problem.', 'Ask a nearby store for stock if you go below your minimum.'],
    owner: 'Head office operations, with the supplier.',
  }),
  problemGuide('complaint', 'Customer complaints', {
    signs: ['A customer is unhappy with food, waiting time or service.', 'A customer says they feel ill after eating.'],
    after: ['Call the store manager if the customer stays unhappy.', 'If someone feels ill, report it as food safety, not as a complaint.', 'Do not argue, and do not promise what you cannot give.'],
    owner: 'Store manager.',
  }),
  problemGuide('building', 'Building, gas and power', {
    signs: ['There is a water leak, a broken door or no power.', 'You smell gas or see smoke.'],
    after: ['Do not use switches when you smell gas.', 'Go back in only when the emergency services say it is safe.', 'Report it when everyone is safe.'],
    owner: 'Store manager, with head office operations.',
  }),
  {
    key: 'sharing', title: 'Sharing stock, machines and staff',
    sections: [
      { title: 'How it works', steps: ['Ask in Store Signal. Say what you need and how much.', 'The app asks the nearest store that can give it and still keep its own minimum.', 'That store accepts or declines. If it does not reply in time, the app asks the next store.', 'The giving store marks it as sent. You confirm when it arrives.'] },
      { title: 'Rules', list: ['Never share food that is on a safety hold.', 'Move cold food in a closed cool box.', 'Return borrowed machines clean.', 'Borrowed staff keep the same pay and breaks.'] },
    ],
  },
  {
    key: 'severity', title: 'Severity levels and response times',
    sections: [
      { title: 'Levels', table: [['Level', 'Meaning', 'Solve within', 'Stores reply within'], ...LEVELS.map((l) => [SEVERITY[l].name, SEVERITY[l].meaning, SEVERITY[l].targetText, `${SEVERITY[l].replyMinutes} minutes`])] },
      { title: 'Good to know', text: 'The app sets the level from facts. You do not have to choose it. A problem moves up one level when several stores have it.' },
    ],
  },
  {
    key: 'maintenance', title: 'Machine maintenance plan',
    sections: [
      { title: 'How often', table: [['Machine', 'Service every', 'What to check'], ...Object.values(MACHINES).map((m) => [m.name, `${m.days} days`, m.check])] },
      { title: 'How to book', steps: ['Open the Calendar page in Store Signal.', 'Choose the store, the machine and the time.', 'Pick a quiet time, such as before opening.', 'Mark the service as done when the technician leaves.'] },
    ],
  },
  {
    key: 'daily', title: 'Opening and closing checklist',
    sections: [
      { title: 'Opening', steps: ['Check fridge and freezer temperatures. Write them down.', 'Check dates and smell of beef, chicken and lettuce.', 'Turn on fryers and grills, and look for leaks.', 'Count beef, chicken, cheese and buns in Store Signal.', 'Test the card reader and the kitchen printer.'] },
      { title: 'Closing', steps: ['Throw away food that is past its time, and write down how much.', 'Clean grills, fryers and all food surfaces.', 'Report anything broken before you leave.', 'Check that fridges are closed and working.'] },
    ],
  },
  {
    key: 'hiring', title: 'Hiring and interviews',
    sections: [
      { title: 'Steps', steps: ['Add the candidate on the Hiring page.', 'Plan a 30 minute interview.', 'Ask every candidate for the same role the same questions.', 'A manager decides. The app never scores a person.'] },
      { title: 'Good questions', list: ['Tell me about a busy shift. What did you do first?', 'What would you do if food smells wrong but the store is full?', 'Which days and hours can you work?', 'How do you help a new person in the team?'] },
      { title: 'Do not ask about', text: 'Age, religion, health, family plans or where someone was born. Ask the people team if you are not sure.' },
    ],
  },
  {
    key: 'training', title: 'First week for new staff',
    sections: [
      { title: 'Before the first shift', table: [['Task', 'Who', 'Needed before work'], ...ONBOARDING.map((t) => [t.name, t.who, t.required ? 'Yes' : 'No'])] },
      { title: 'First five shifts', table: [['Shift', 'Cook', 'Cashier', 'Kitchen helper'], ...FIRST_SHIFTS.cook.map((step, i) => [i + 1, step, FIRST_SHIFTS.cashier[i], FIRST_SHIFTS.helper[i]])] },
    ],
  },
]);

export const findGuide = (key) => GUIDES.find((g) => g.key === key);

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ESCAPES[c]);

const items = (tag, rows) => `<${tag}>${rows.map((r) => `<li><p>${escapeHtml(r)}</p></li>`).join('')}</${tag}>`;
const table = ([head, ...rows]) => {
  const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}><p>${escapeHtml(c)}</p></${tag}>`).join('')}</tr>`;
  return `<table><tbody>${row(head, 'th')}${rows.map((r) => row(r, 'td')).join('')}</tbody></table>`;
};

const links = (rows) => `<ul>${rows.map((r) => `<li><p><a href="${escapeHtml(r.url)}">${escapeHtml(r.title)}</a></p></li>`).join('')}</ul>`;

/** Turns sections into the page format of Confluence. Every value is escaped. */
export const toPage = (sections) =>
  sections
    .map((s) => `${s.title ? `<h2>${escapeHtml(s.title)}</h2>` : ''}${s.text ? `<p>${escapeHtml(s.text)}</p>` : ''}${s.list?.length ? items('ul', s.list) : ''}${s.steps?.length ? items('ol', s.steps) : ''}${s.links?.length ? links(s.links) : ''}${s.table ? table(s.table) : ''}`)
    .join('');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };

/** Readable text of a page, for an answer in chat. */
export const pageText = (html) =>
  String(html ?? '')
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/(td|th)>/g, ' | ')
    .replace(/<(br|\/p|\/h\d|\/tr|\/ul|\/ol)[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all)
    .replace(/- \s+/g, '- ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

/** Only letters and numbers reach the search, so nobody can change the query. */
export const searchWords = (question) => (String(question ?? '').match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).slice(0, 12).join(' ');
