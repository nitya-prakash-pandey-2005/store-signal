import { randomUUID } from 'node:crypto';
import { fetch } from '@forge/api';
import { createConfluence } from './adapters/confluence.js';
import { createGoogle } from './adapters/google.js';
import { createJira, loadPhoto, loadVoice, readTicket, searchUsers } from './adapters/jira.js';
import { readLater } from './adapters/queue.js';
import { createReader } from './adapters/reader.js';
import { createRepository } from './adapters/repository.js';
import { invalid } from './domain/errors.js';
import { createAssistant } from './services/assistant.js';
import { createDirectory } from './services/directory.js';
import { createGuides } from './services/guides.js';
import { createHiring } from './services/hiring.js';
import { createIncidents } from './services/incidents.js';
import { createIntake } from './services/intake.js';
import { createMaintenance } from './services/maintenance.js';
import { createMeetings } from './services/meetings.js';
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
export const guides = createGuides(ctx, createConfluence());
export const incidents = createIncidents(ctx, transfers, guides);
export const intake = createIntake(ctx, {
  transfers,
  incidents,
  guides,
  tickets: { read: readTicket, loadPhoto, loadVoice },
  reader: createReader({ fetch }),
});
export const quick = createQuickReports(ctx, { readLater });
export const directory = createDirectory(ctx);
export const hiring = createHiring(ctx, guides);
export const maintenance = createMaintenance(ctx);
export const meetings = createMeetings(ctx, createGoogle());
export const assistant = createAssistant(ctx, { transfers, incidents, directory, hiring, guides, maintenance, meetings, findPeople: searchUsers });

/** Identity always comes from Forge, never from chat or page input. */
export async function actorFor(accountId) {
  const settings = await requireSettings();
  return { accountId, isHeadOffice: Boolean(accountId) && settings.headOffice.includes(accountId) };
}
