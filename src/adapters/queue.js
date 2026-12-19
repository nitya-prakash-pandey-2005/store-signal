import { Queue } from '@forge/events';

const tickets = new Queue({ key: 'tickets-to-read' });

/** Photos and voice notes take longer than a page or a Jira event may wait, so a queue reads them. */
export const readLater = (issueKey) => tickets.push({ body: { issueKey } });
