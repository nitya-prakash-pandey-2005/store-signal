import { Filter, FilterConditions, kvs } from '@forge/kvs';

const ENTITY = 'doc';
const MAX_ATTEMPTS = 5;
const keyOf = (kind, id) => `${kind}:${id}`;
/** Forge integers hold 32 bits, which is too small for milliseconds. So `changedAt` is in seconds. */
const wrap = (kind, body, version) => ({ kind, version, changedAt: Math.floor(Date.now() / 1000), body });

/**
 * Forge storage with optimistic locking. Every document has a version, and a
 * write only succeeds if nobody else changed the document since it was read.
 */
export function createRepository(storage = kvs) {
  const entity = () => storage.entity(ENTITY);
  const read = (kind, id) => entity().get(keyOf(kind, id));

  async function get(kind, id) {
    return (await read(kind, id))?.body;
  }

  async function create(kind, id, body) {
    await entity().set(keyOf(kind, id), wrap(kind, body, 1), { keyPolicy: 'FAIL_IF_EXISTS' });
  }

  /** Adds many new documents with few requests. Storage takes 25 at a time. */
  async function createMany(kind, entries) {
    for (let i = 0; i < entries.length; i += 25) {
      const items = entries
        .slice(i, i + 25)
        .map(([id, body]) => ({ key: keyOf(kind, id), value: wrap(kind, body, 1), entityName: ENTITY }));
      const { failedKeys } = await storage.batchSet(items);
      if (failedKeys.length) throw new Error(`${failedKeys.length} ${kind} documents were not saved`);
    }
  }

  async function update(kind, id, change) {
    for (let attempt = 1; ; attempt += 1) {
      const current = await read(kind, id);
      const body = change(current?.body);
      const version = current?.version ?? 0;
      try {
        await storage
          .transact()
          .set(keyOf(kind, id), wrap(kind, body, version + 1), {
            entityName: ENTITY,
            conditions: current
              ? new Filter().and('version', FilterConditions.equalTo(version))
              : new Filter().and('version', FilterConditions.notExists()),
          })
          .execute();
        return body;
      } catch (error) {
        const latest = await read(kind, id);
        const changedByOthers = (latest?.version ?? 0) !== version;
        if (!changedByOthers || attempt >= MAX_ATTEMPTS) throw error;
      }
    }
  }

  async function list(kind) {
    const bodies = [];
    let cursor;
    do {
      let query = entity().query().index('by-kind', { partition: [kind] }).limit(100);
      if (cursor) query = query.cursor(cursor);
      const page = await query.getMany();
      bodies.push(...page.results.map((r) => r.value.body));
      cursor = page.nextCursor;
    } while (cursor);
    return bodies;
  }

  return { get, create, createMany, update, list };
}
