import { sampleStock, sampleStores } from '../data/sample.js';
import { conflict, forbidden, invalid } from '../domain/errors.js';
import { requireHeadOffice } from '../domain/policy.js';

export function createSetup({ repository, isJiraAdmin }) {
  /** Saves the project to use. The admin who runs setup becomes head office. */
  async function save({ projectId, projectKey, issueTypeId }, accountId) {
    if (!(await isJiraAdmin())) throw forbidden('Only a Jira admin can set up Store Signal.');
    if (!projectId || !issueTypeId) throw invalid('Choose a project and a request type.');
    return repository.update('settings', 'main', (current) => ({
      ...current,
      projectId,
      projectKey,
      issueTypeId,
      headOffice: [...new Set([...(current?.headOffice ?? []), accountId])],
    }));
  }

  /** Loads the sample network. Existing stores are never overwritten. */
  async function loadSample() {
    if (!(await isJiraAdmin())) throw forbidden('Only a Jira admin can load sample data.');
    const existing = new Set((await repository.list('store')).map((s) => s.id));
    const missing = sampleStores().filter((s) => !existing.has(s.id));
    const stock = new Map(sampleStock().map((s) => [s.storeId, s]));
    // Stock first: a store must never appear before its shelves exist.
    await repository.createMany('stock', missing.map((s) => [s.id, stock.get(s.id)]));
    await repository.createMany('store', missing.map((s) => [s.id, s]));
    return { added: missing.length };
  }

  /** Gives someone head office access. */
  async function addHeadOffice(accountId, name, actor) {
    requireHeadOffice(actor);
    if (!accountId) throw invalid('Choose a person first.');
    return repository.update('settings', 'main', (s) => ({
      ...s,
      headOffice: [...new Set([...s.headOffice, accountId])],
      names: { ...s.names, [accountId]: name },
    }));
  }

  async function removeHeadOffice(accountId, actor) {
    requireHeadOffice(actor);
    return repository.update('settings', 'main', (s) => {
      const headOffice = s.headOffice.filter((id) => id !== accountId);
      if (!headOffice.length) throw conflict('At least one person must stay in head office.');
      return { ...s, headOffice };
    });
  }

  return { save, loadSample, addHeadOffice, removeHeadOffice };
}
