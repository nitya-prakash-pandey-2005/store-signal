/**
 * The facts Store Signal saves on each ticket as the issue property "store-signal".
 * manifest.yml (jira:entityProperty) indexes them, so anyone can search tickets in JQL, for example
 *   storeSignalSeverity = "critical" AND storeSignalBatch = "BE-203"
 *   storeSignalIncident = "SIG-12"
 * Values are plain strings, so every field supports = and !=.
 */
export function searchFacts({ kind, severity, category, store, itemKey, batch, incidentKey }) {
  const facts = {
    kind,
    severity,
    type: category ?? (kind === 'request' ? 'shortage' : ''),
    store: store?.name ?? '',
    storeId: store?.id ?? '',
    item: itemKey ?? '',
    batch: batch ?? '',
    incident: incidentKey ?? '',
  };
  return Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, String(v ?? '')]));
}

/** The JQL names, kept in one place so the manifest, the README and the tests agree. */
export const SEARCH_FIELDS = {
  kind: 'storeSignalKind',
  severity: 'storeSignalSeverity',
  type: 'storeSignalType',
  store: 'storeSignalStore',
  storeId: 'storeSignalStoreId',
  item: 'storeSignalItem',
  batch: 'storeSignalBatch',
  incident: 'storeSignalIncident',
};
