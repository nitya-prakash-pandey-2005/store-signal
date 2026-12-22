/** Pure helpers for the one-click demo project. */

/** Jira service templates, most common first. Sites differ, so the first one Jira accepts is used. */
export const DEMO_TEMPLATES = [
  'com.atlassian.servicedesk:simplified-general-service-desk-it',
  'com.atlassian.servicedesk:simplified-it-service-management',
  'com.atlassian.servicedesk:simplified-general-service-desk-business',
];

/** BRF, then BRF2, BRF3...: the first project key that is still free. */
export function pickDemoKey(taken) {
  const used = new Set(taken.map((k) => k.toUpperCase()));
  if (!used.has('BRF')) return 'BRF';
  for (let n = 2; n < 100; n++) if (!used.has(`BRF${n}`)) return `BRF${n}`;
  throw new Error('No free project key for the demo.');
}

/** A work type for store tickets: an incident or request type if there is one, otherwise the first. */
export function pickWorkType(types) {
  return types.find((t) => /incident/i.test(t.name)) ?? types.find((t) => /request/i.test(t.name)) ?? types[0];
}

/** The moves of a workflow that end in a Done status. */
export function closeTransitions(workflow, statuses) {
  const done = new Set(statuses.filter((s) => s.statusCategory === 'DONE').map((s) => s.statusReference));
  return workflow.transitions.filter((t) => t.type !== 'INITIAL' && done.has(t.toStatusReference)).map((t) => t.id);
}
