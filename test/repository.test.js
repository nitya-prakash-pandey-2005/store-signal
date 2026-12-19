import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepository } from '../src/adapters/repository.js';

/** Forge rejects an integer attribute that does not fit in 32 bits. */
const checkTypes = (value) => {
  for (const name of ['version', 'changedAt']) {
    if ((value[name] | 0) !== value[name]) throw new Error(`INVALID_TYPE ${name}`);
  }
};

/** Storage double that enforces types and the version condition like the real service. */
function fakeStorage({ beforeWrite = () => {} } = {}) {
  const data = new Map();
  const entity = {
    get: async (key) => structuredClone(data.get(key)),
    set: async (key, value) => {
      checkTypes(value);
      if (data.has(key)) throw new Error('KEY_EXISTS');
      data.set(key, value);
    },
  };
  return {
    data,
    entity: () => entity,
    transact: () => {
      let write;
      return {
        set(key, value) {
          write = { key, value };
          return this;
        },
        async execute() {
          checkTypes(write.value);
          beforeWrite(data);
          const version = data.get(write.key)?.version ?? 0;
          if (write.value.version !== version + 1) throw new Error('CONDITION_FAILED');
          data.set(write.key, write.value);
        },
      };
    },
  };
}

test('retries when another user changed the document first', async () => {
  let interfered = false;
  const storage = fakeStorage({
    beforeWrite: (data) => {
      if (interfered) return;
      interfered = true;
      data.set('stock:a', { kind: 'stock', version: 2, changedAt: 1, body: { n: 10 } });
    },
  });
  const repo = createRepository(storage);
  await repo.create('stock', 'a', { n: 1 });
  assert.deepEqual(await repo.update('stock', 'a', (s) => ({ n: s.n + 1 })), { n: 11 });
});

test('does not retry when storage itself fails', async () => {
  let writes = 0;
  const storage = fakeStorage({ beforeWrite: () => { writes += 1; throw new Error('DOWN'); } });
  const repo = createRepository(storage);
  await repo.create('stock', 'a', { n: 1 });
  await assert.rejects(repo.update('stock', 'a', (s) => s), /DOWN/);
  assert.equal(writes, 1);
});

test('saves many documents in groups of 25 and reports failures', async () => {
  const sizes = [];
  const batchSet = async (items) => { items.forEach((i) => checkTypes(i.value)); sizes.push(items.length); return { failedKeys: [] }; };
  const entries = Array.from({ length: 60 }, (_, i) => [`s${i}`, { n: i }]);
  await createRepository({ entity: () => ({}), batchSet }).createMany('store', entries);
  assert.deepEqual(sizes, [25, 25, 10]);
  const failing = createRepository({ entity: () => ({}), batchSet: async () => ({ failedKeys: [{}] }) });
  await assert.rejects(failing.createMany('store', entries), /not saved/);
});
