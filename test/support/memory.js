/** In-memory stand-ins with the same contract as the Forge storage and Jira adapters. */
export function memoryRepository() {
  const docs = new Map();
  const key = (kind, id) => `${kind}:${id}`;
  const copy = (value) => (value === undefined ? undefined : structuredClone(value));
  return {
    get: async (kind, id) => copy(docs.get(key(kind, id))),
    create: async (kind, id, body) => {
      if (docs.has(key(kind, id))) throw new Error(`${key(kind, id)} already exists`);
      docs.set(key(kind, id), copy(body));
    },
    createMany: async (kind, entries) => entries.forEach(([id, body]) => docs.set(key(kind, id), copy(body))),
    list: async (kind) =>
      [...docs].filter(([k]) => k.startsWith(`${kind}:`)).map(([, body]) => copy(body)),
    update: async (kind, id, change) => {
      const next = change(copy(docs.get(key(kind, id))));
      docs.set(key(kind, id), copy(next));
      return copy(next);
    },
  };
}

export function fakeJira() {
  const calls = [];
  let next = 1;
  const record = (name) => async (...args) => void calls.push([name, ...args]);
  return {
    calls,
    createIssue: async (issue) => {
      calls.push(['createIssue', issue]);
      return `SIG-${next++}`;
    },
    comment: record('comment'),
    close: record('close'),
    link: record('link'),
    describe: record('describe'),
    note: record('note'),
    attach: record('attach'),
    setDueDate: record('setDueDate'),
    index: record('index'),
  };
}
