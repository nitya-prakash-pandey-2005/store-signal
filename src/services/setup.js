import { sampleStock, sampleStores } from '../data/sample.js';
import { forbidden, invalid } from '../domain/errors.js';

export function createSetup({ repository, isJiraAdmin }) {
  /** Saves the project to use. The admin who runs setup becomes head office. */
  async function save({ projectId, projectKey, issueTypeId }, accountId) {
    if (!(await isJiraAdmin())) throw forbidden('Only a Jira admin can set up Store Signal.');
    if (!projectId || !issueTypeId) throw invalid('Choose a project and a request type.');
    return repository.update('settings', 'main', (current) => ({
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
    await Promise.all(
      missing.map(async (store) => {
        await repository.update('stock', store.id, () => stock.get(store.id));
        await repository.create('store', store.id, store);
      }),
    );
    return { added: missing.length };
  }

  return { save, loadSample };
}
