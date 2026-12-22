import { sampleStock, sampleStores } from '../data/sample.js';
import { conflict, forbidden, invalid } from '../domain/errors.js';
import { requireHeadOffice } from '../domain/policy.js';

export function createSetup({ repository, isJiraAdmin, createDemoProject, addCloseCheck }) {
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

  /**
   * One click for a judge: a new service project, the Jira close check on its workflow,
   * the 120 sample stores, and the admin as head office.
   */
  async function createDemo(accountId) {
    if (!(await isJiraAdmin())) throw forbidden('Only a Jira admin can create the demo project.');
    const project = await createDemoProject(accountId);
    let closeCheck = 0;
    try {
      closeCheck = await addCloseCheck(project.projectId, project.issueTypeId);
    } catch (error) {
      // The demo still works. An admin can add the check by hand (README, Install step 7).
      console.error('Adding the close check failed', error.message);
    }
    const { added } = await loadSample();
    await save(project, accountId);
    return { ...project, stores: added, closeCheck };
  }

  return { save, loadSample, createDemo, addHeadOffice, removeHeadOffice };
}
