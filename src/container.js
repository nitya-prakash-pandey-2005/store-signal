import { randomUUID } from 'node:crypto';
import { fetch } from '@forge/api';
import { createJira, loadPhoto, loadVoice, readTicket } from './adapters/jira.js';
import { readLater } from './adapters/queue.js';
import { createReader } from './adapters/reader.js';
import { createRepository } from './adapters/repository.js';
import { invalid } from './domain/errors.js';
import { createAssistant } from './services/assistant.js';
import { createDirectory } from './services/directory.js';
import { createHiring } from './services/hiring.js';
import { createIncidents } from './services/incidents.js';
import { createIntake } from './services/intake.js';
import { createContext } from './services/network.js';
import { createQuickReports } from './services/quick.js';
import { createTransfers } from './services/transfers.js';

export const repository = createRepository();

export const findSettings = () => repository.get('settings', 'main');

async function requireSettings() {
  const settings = await findSettings();
  if (!settings) throw invalid('Store Signal is not set up yet. A Jira admin can open the app to finish setup.');
  return settings;
}

const ctx = createContext({ repository, jira: createJira(requireSettings), newId: () => randomUUID() });

export const transfers = createTransfers(ctx);
export const incidents = createIncidents(ctx, transfers);
export const intake = createIntake(ctx, {
  transfers,
  incidents,
  tickets: { read: readTicket, loadPhoto, loadVoice },
  reader: createReader({ fetch }),
});
export const quick = createQuickReports(ctx, { readLater });
export const directory = createDirectory(ctx);
export const hiring = createHiring(ctx);
export const assistant = createAssistant(ctx, { transfers, incidents, directory, hiring });

/** Identity always comes from Forge, never from chat or page input. */
export async function actorFor(accountId) {
  const settings = await requireSettings();
  return { accountId, isHeadOffice: Boolean(accountId) && settings.headOffice.includes(accountId) };
}
