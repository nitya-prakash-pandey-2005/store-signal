import { parseTicket } from '../domain/parse.js';

const ASK = { store: 'your store area', item: 'the item', quantity: 'the quantity' };

/** Handles tickets raised in the JSM portal instead of through Rovo. */
export function createIntake(ctx, transfers, incidents) {
  async function handleTicket({ issueKey, summary, description }) {
    const ticket = parseTicket(`${summary}\n${description ?? ''}`, await ctx.repository.list('store'));
    if (ticket.missing.length) {
      const needed = ticket.missing.map((field) => ASK[field]).join(', ');
      await ctx.jira.comment(issueKey, `Store Signal needs more details: ${needed}. Please raise a new request that includes them.`);
      return { handled: false, missing: ticket.missing };
    }
    const actor = { accountId: 'portal', isHeadOffice: true };
    const { type, missing, unit, ...fields } = ticket;
    const input = { ...fields, issueKey, note: summary };
    const result = type === 'problem'
      ? await incidents.reportProblem(input, actor)
      : await transfers.report(input, actor);
    return { handled: true, type, id: result.id };
  }

  return { handleTicket };
}
