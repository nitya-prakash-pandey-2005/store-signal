import { findItem } from '../domain/catalogue.js';
import { invalid, notFound } from '../domain/errors.js';
import { FIRST_READING, FIRST_SHIFTS, GUIDES, HOME_TITLE, findGuide, pageText, searchWords, toPage } from '../domain/guides.js';
import { ONBOARDING } from '../domain/hiring.js';
import { requireHeadOffice } from '../domain/policy.js';
import { CATEGORIES } from '../domain/problems.js';
import { SEVERITY } from '../domain/severity.js';

const MAX_TEXT = 3000;

/** Company guides in Confluence: the app writes them, links them on tickets and answers from them. */
export function createGuides(ctx, confluence) {
  const { repository } = ctx;
  const load = () => repository.get('settings', 'guides');

  const status = async () => {
    const saved = await load();
    return { space: saved?.space ?? null, home: saved?.home ?? null, added: Object.keys(saved?.pages ?? {}), total: GUIDES.length, all: GUIDES.map(({ key, title }) => ({ key, title })), pages: saved?.pages ?? {} };
  };

  async function spaces(actor) {
    requireHeadOffice(actor);
    return confluence.listSpaces();
  }

  /** Creates the home page. The guides follow one by one, so the page can show progress. */
  async function start({ spaceId }, actor) {
    requireHeadOffice(actor);
    const space = (await confluence.listSpaces()).find((s) => s.id === String(spaceId));
    if (!space) throw invalid('Choose a Confluence space.');
    const home = await confluence.savePage({
      spaceId: space.id,
      title: HOME_TITLE,
      html: toPage([
        { text: 'These guides tell store teams what to do. Store Signal links the right guide on each ticket, and the Rovo agent answers questions from them. You can edit every page.' },
        { text: 'Brightfork Burgers is an invented company. Check local food safety rules before you use these guides in a real store.' },
      ]),
    });
    await repository.update('settings', 'guides', (g) => ({ space, home, pages: g?.space?.id === space.id ? g.pages : {} }));
    return status();
  }

  async function add({ key }, actor) {
    requireHeadOffice(actor);
    const guide = findGuide(key);
    const saved = await load();
    if (!guide) throw notFound('That guide was not found.');
    if (!saved) throw invalid('Choose a Confluence space first.');
    const page = await confluence.savePage({ spaceId: saved.space.id, parentId: saved.home.id, title: guide.title, html: toPage(guide.sections) });
    await repository.update('settings', 'guides', (g) => ({ ...g, pages: { ...g.pages, [key]: page } }));
    return page;
  }

  /** The guide for a problem type, or null when there is none yet. */
  async function forProblem(category) {
    const page = (await load())?.pages[category];
    return page?.url ? { title: page.title, url: page.url } : null;
  }

  /** Finds the best pages for a question and returns their text. */
  async function ask(question) {
    const words = searchWords(question);
    if (!words) throw invalid('Ask a question first.');
    const saved = await load();
    if (!saved) throw invalid('There are no company guides yet. Head office can add them under Settings in Store Signal.');
    const found = await confluence.search(saved.space.key, words, 3);
    const best = found.filter((p) => p.id !== saved.home.id).slice(0, 2);
    const pages = await Promise.all(best.map((p) => confluence.readPage(p.id)));
    return {
      answerFrom: pages.map((p, i) => ({ title: p.title, url: p.url ?? best[i].url, text: pageText(p.html).slice(0, MAX_TEXT) })),
      ...(pages.length ? {} : { message: 'No guide covers this. Say so, and do not guess.' }),
    };
  }

  /** Writes what happened after a chain-wide incident. The incident is already closed, so this never blocks it. */
  async function writeReview(incident) {
    const saved = await load();
    if (!saved) return null;
    const names = new Map((await repository.list('store')).map((s) => [s.id, s.area]));
    const minutes = (from, to) => `${Math.max(1, Math.round((to - from) / 60_000))} minutes`;
    const item = findItem(incident.itemKey)?.name;
    const type = CATEGORIES[incident.category].name;
    return confluence.savePage({
      spaceId: saved.space.id,
      parentId: saved.home.id,
      title: `Incident review ${incident.issueKey}: ${type}${item ? `, ${item}` : ''}`,
      html: toPage([
        { title: 'What happened', table: [
          ['Fact', 'Value'],
          ['Jira ticket', incident.issueKey],
          ['Problem', type],
          ...(item ? [['Item', item]] : []),
          ...(incident.batch ? [['Batch', incident.batch]] : []),
          ['Severity', SEVERITY[incident.severity]?.name ?? ''],
          ['Stores that reported it', incident.storeIds.map((id) => names.get(id) ?? id).join(', ')],
          ['Started', new Date(incident.createdAt).toUTCString()],
          ['Time to solve', minutes(incident.createdAt, incident.resolvedAt)],
          ...(incident.alert ? [['Alert sent to', `${incident.alert.storeIds.length} stores`]] : []),
        ] },
        ...(incident.alert ? [{ title: 'Alert message', text: incident.alert.message }] : []),
        { title: 'For the team to fill in', list: ['What was the cause?', 'What went well?', 'What will we change, and who does it?'] },
      ]),
    });
  }

  /**
   * A first week plan for a new person, made from the company guides.
   * The page has no name on it, because more people can open Confluence than the hiring ticket.
   */
  async function writeOnboarding(hire) {
    const saved = await load();
    if (!saved) return null;
    const role = findItem(hire.roleKey).name;
    const { name: store } = await ctx.store(hire.storeId);
    const reading = FIRST_READING[hire.roleKey].map((key) => saved.pages[key]).filter((p) => p?.url);
    return confluence.savePage({
      spaceId: saved.space.id,
      parentId: saved.home.id,
      title: `First week plan ${hire.issueKey}: ${role} at ${store}`,
      html: toPage([
        { title: 'Welcome to the team', text: `This is your plan for the first five shifts as a ${role.toLowerCase()} at ${store}. Your store manager can change this page.` },
        { title: 'Before your first shift', table: [['Task', 'Who helps you', 'Needed before you work'], ...ONBOARDING.map((t) => [t.name, t.who, t.required ? 'Yes' : 'No'])] },
        { title: 'Your first five shifts', table: [['Shift', 'What you do'], ...FIRST_SHIFTS[hire.roleKey].map((step, i) => [i + 1, step])] },
        ...(reading.length ? [{ title: 'Read these guides first', links: reading }] : []),
        { title: 'If something is wrong', text: 'Tell your store manager at once. Stop using food that looks or smells bad. Nobody will blame you for asking.' },
      ]),
    });
  }

  /** A page with the numbers of a period. Each one gets its own page, so reports can be compared. */
  async function writeReport(facts) {
    const saved = await load();
    if (!saved) throw invalid('There are no company guides yet. Head office can add them under Settings in Store Signal.');
    const list = (rows) => (rows.length ? rows.map((r) => `${r.name}: ${r.count}`) : ['Nothing in this period']);
    return confluence.savePage({
      spaceId: saved.space.id,
      parentId: saved.home.id,
      title: `Operations report, ${new Date(ctx.now()).toISOString().slice(0, 16).replace('T', ' ')} UTC`,
      html: toPage([
        { title: `Last ${facts.days} days`, table: [
          ['Number', 'Value'],
          ['Problems reported', facts.problems],
          ['Requests for help', facts.requests],
          ['Chain-wide incidents', facts.chainWideIncidents],
          ['Requests that needed head office', facts.neededHeadOffice],
          ['Typical time until help arrived', facts.medianMinutesUntilHelpArrived === null ? 'No finished transfer yet' : `${facts.medianMinutesUntilHelpArrived} minutes`],
        ] },
        { title: 'Most common problems', list: list(facts.problemTypes) },
        { title: 'Items with the most problems', list: list(facts.problemItems) },
        { title: 'Stores with the most problems', list: list(facts.storesWithMostProblems) },
        { title: 'Most requested', list: list(facts.mostRequested) },
        { title: 'Stores that helped most', list: list(facts.storesThatHelpedMost) },
        { title: 'Overdue maintenance', list: facts.overdueMaintenance.length ? facts.overdueMaintenance : ['None recorded'] },
      ]),
    });
  }

  return { writeReport, status, spaces, start, add, forProblem, ask, writeReview, writeOnboarding };
}
