import test from 'node:test';
import assert from 'node:assert/strict';
import {
  batchesOf,
  dispatch,
  giveBack,
  isLow,
  needsCount,
  receive,
  recordCount,
  release,
  reserve,
  spareQuantity,
} from '../src/domain/inventory.js';

const shelf = (entry) => ({ storeId: 's1', items: { beef: { quantity: 10, minimum: 2, reserved: 0, batch: 'BE-201', ...entry } } });
const isConflict = (error) => error.code === 'CONFLICT';
const isInvalid = (error) => error.code === 'INVALID';

// spareQuantity = quantity - minimum - reserved, never below zero.
const SPARE = [
  [{ quantity: 10, minimum: 2, reserved: 0 }, 8],
  [{ quantity: 10, minimum: 2, reserved: 3 }, 5],
  [{ quantity: 10, minimum: 2 }, 8],
  [{ quantity: 2, minimum: 2, reserved: 0 }, 0],
  [{ quantity: 1, minimum: 6, reserved: 0 }, 0],
  [{ quantity: 10, minimum: 2, reserved: 20 }, 0],
  [{ quantity: 0, minimum: 0, reserved: 0 }, 0],
  [{ quantity: 7.5, minimum: 2.25, reserved: 1 }, 4.25],
  [null, 0],
  [undefined, 0],
];
for (const [entry, spare] of SPARE) {
  test(`spareQuantity(${JSON.stringify(entry)}) is ${spare}`, () => {
    assert.equal(spareQuantity(entry), spare);
  });
}

const BATCHES = [
  [undefined, []],
  [null, []],
  [{}, []],
  [{ batch: null }, []],
  [{ batch: 'BE-201' }, ['BE-201']],
  [{ batch: 'BE-201', batches: ['BE-201', 'BE-202'] }, ['BE-201', 'BE-202']],
  [{ batch: null, batches: ['CH-200', 'CH-203'] }, ['CH-200', 'CH-203']],
  [{ batch: 'X', batches: [] }, []],
];
for (const [entry, expected] of BATCHES) {
  test(`batchesOf(${JSON.stringify(entry)})`, () => {
    assert.deepEqual(batchesOf(entry), expected);
  });
}

// receive: [existing entry or null, quantity, batch, expected batch, expected batches, expected quantity]
const RECEIVE = [
  [null, 5, 'BE-201', 'BE-201', ['BE-201'], 5],
  [null, 5, null, null, [], 5],
  [{ quantity: 10, batch: 'BE-201' }, 4, 'BE-201', 'BE-201', ['BE-201'], 14],
  [{ quantity: 10, batch: 'BE-201' }, 4, 'BE-202', null, ['BE-201', 'BE-202'], 14],
  [{ quantity: 0, batch: 'BE-201' }, 4, 'BE-202', 'BE-202', ['BE-202'], 4],
  [{ quantity: 10, batch: 'BE-201' }, 4, null, null, ['BE-201'], 14],
  [{ quantity: 10, batch: null, batches: ['BE-201', 'BE-202'] }, 3, 'BE-203', null, ['BE-201', 'BE-202', 'BE-203'], 13],
  [{ quantity: 10, batch: null, batches: ['BE-201', 'BE-202'] }, 3, 'BE-202', null, ['BE-201', 'BE-202'], 13],
  [{ quantity: 10, batch: null, batches: [] }, 2, null, null, [], 12],
  [{ quantity: 10, batch: null, batches: [] }, 2, 'BE-200', null, ['BE-200'], 12],
  [{ quantity: 1, batch: 'CH-200', batches: ['CH-200'] }, 0.5, 'CH-200', 'CH-200', ['CH-200'], 1.5],
  [{ quantity: 0, batch: null, batches: ['OLD-1'] }, 6, 'NEW-2', 'NEW-2', ['NEW-2'], 6],
];
for (const [i, [entry, quantity, batch, expBatch, expBatches, expQuantity]] of RECEIVE.entries()) {
  test(`receive case ${i}: ${quantity} of ${batch} into ${JSON.stringify(entry)}`, () => {
    const stock = entry ? shelf(entry) : { storeId: 's1', items: {} };
    const before = structuredClone(stock);
    const next = receive(stock, 'beef', quantity, batch);
    const got = next.items.beef;
    assert.equal(got.quantity, expQuantity);
    assert.equal(got.batch, expBatch);
    assert.deepEqual(got.batches, expBatches);
    assert.deepEqual(stock, before, 'input is not changed');
    if (entry) {
      assert.equal(got.minimum, stock.items.beef.minimum);
      assert.equal(got.reserved, stock.items.beef.reserved);
    }
  });
}

test('receive keeps other items on the shelf untouched', () => {
  const stock = { storeId: 's1', items: { beef: { quantity: 3, minimum: 1, batch: 'A' }, buns: { quantity: 9, minimum: 4 } } };
  const next = receive(stock, 'beef', 2, 'A');
  assert.equal(next.items.buns, stock.items.buns);
  assert.equal(next.storeId, 's1');
});

test('receiving three different batches lists all three once', () => {
  let stock = { storeId: 's1', items: {} };
  for (const batch of ['A1', 'B2', 'A1', 'C3', 'B2']) stock = receive(stock, 'beef', 1, batch);
  assert.equal(stock.items.beef.quantity, 5);
  assert.equal(stock.items.beef.batch, null);
  assert.deepEqual(stock.items.beef.batches, ['A1', 'B2', 'C3']);
});

// reserve: [quantity, minimum, reserved, ask, expected reserved or 'conflict']
const RESERVE = [
  [10, 2, 0, 8, 8],
  [10, 2, 0, 1, 1],
  [10, 2, 3, 5, 8],
  [10, 2, 0, 0, 0],
  [10, 2, 0, 9, 'conflict'],
  [10, 2, 3, 6, 'conflict'],
  [2, 2, 0, 1, 'conflict'],
  [1, 6, 0, 1, 'conflict'],
  [10, 0, 0, 10, 10],
  [10, 0, 0, 10.5, 'conflict'],
  [7.5, 2.5, 0, 5, 5],
];
for (const [quantity, minimum, reserved, ask, expected] of RESERVE) {
  test(`reserve ${ask} with quantity ${quantity}, minimum ${minimum}, reserved ${reserved}`, () => {
    const stock = shelf({ quantity, minimum, reserved });
    if (expected === 'conflict') {
      assert.throws(() => reserve(stock, 'beef', ask), isConflict);
      return;
    }
    const next = reserve(stock, 'beef', ask);
    assert.equal(next.items.beef.reserved, expected);
    assert.equal(next.items.beef.quantity, quantity, 'reserving does not move stock');
    assert.ok(spareQuantity(next.items.beef) >= 0);
    assert.equal(stock.items.beef.reserved, reserved, 'input is not changed');
  });
}

test('reserve refuses an item the store does not carry', () => {
  assert.throws(() => reserve(shelf({}), 'cheese', 1), isConflict);
});

test('reserving all spare twice in a row is refused the second time', () => {
  const once = reserve(shelf({ quantity: 10, minimum: 2 }), 'beef', 8);
  assert.throws(() => reserve(once, 'beef', 1), isConflict);
});

// release: [reserved, release, expected reserved]
const RELEASE = [
  [5, 3, 2],
  [5, 5, 0],
  [5, 9, 0],
  [0, 4, 0],
  [undefined, 2, 0],
  [8, 0, 8],
  [2.5, 1, 1.5],
];
for (const [reserved, amount, expected] of RELEASE) {
  test(`release ${amount} from reserved ${reserved} leaves ${expected}`, () => {
    const next = release(shelf({ reserved }), 'beef', amount);
    assert.equal(next.items.beef.reserved, expected);
    assert.equal(next.items.beef.quantity, 10);
  });
}

test('release on an item the store does not carry returns the same stock', () => {
  const stock = shelf({});
  assert.equal(release(stock, 'cheese', 3), stock);
});

for (const amount of [1, 3, 8]) {
  test(`reserve then release ${amount} restores the hold`, () => {
    const stock = shelf({ quantity: 10, minimum: 2, reserved: 0 });
    assert.equal(release(reserve(stock, 'beef', amount), 'beef', amount).items.beef.reserved, 0);
  });
}

// dispatch: [quantity, reserved, send, expected quantity or 'conflict', expected reserved]
const DISPATCH = [
  [10, 4, 4, 6, 0],
  [10, 4, 2, 8, 2],
  [10, 0, 3, 7, 0],
  [10, 4, 10, 0, 0],
  [10, 0, 11, 'conflict'],
  [0, 0, 1, 'conflict'],
  [5.5, 1, 0.5, 5, 0.5],
  [10, 2, 0, 10, 2],
];
for (const [quantity, reserved, send, expQuantity, expReserved] of DISPATCH) {
  test(`dispatch ${send} from quantity ${quantity} with ${reserved} reserved`, () => {
    const stock = shelf({ quantity, reserved });
    if (expQuantity === 'conflict') {
      assert.throws(() => dispatch(stock, 'beef', send), isConflict);
      return;
    }
    const next = dispatch(stock, 'beef', send);
    assert.equal(next.items.beef.quantity, expQuantity);
    assert.equal(next.items.beef.reserved, expReserved);
    assert.ok(next.items.beef.quantity >= 0 && next.items.beef.reserved >= 0);
    assert.equal(stock.items.beef.quantity, quantity, 'input is not changed');
  });
}

test('dispatch refuses an item the store does not carry', () => {
  assert.throws(() => dispatch(shelf({}), 'cheese', 1), isConflict);
});

test('reserve then dispatch the same amount clears the hold and removes the stock', () => {
  const held = reserve(shelf({ quantity: 12, minimum: 2 }), 'beef', 6);
  const sent = dispatch(held, 'beef', 6);
  assert.deepEqual([sent.items.beef.quantity, sent.items.beef.reserved], [6, 0]);
  assert.equal(sent.items.beef.batch, 'BE-201');
});

// giveBack: [quantity, give back, expected quantity]
const GIVE_BACK = [
  [3, 1, 2],
  [3, 3, 0],
  [3, 5, 0],
  [0, 2, 0],
  [2.5, 1, 1.5],
  [4, 0, 4],
];
for (const [quantity, amount, expected] of GIVE_BACK) {
  test(`giveBack ${amount} from quantity ${quantity} leaves ${expected}`, () => {
    const next = giveBack(shelf({ quantity, reserved: 1 }), 'beef', amount);
    assert.equal(next.items.beef.quantity, expected);
    assert.equal(next.items.beef.reserved, 1);
  });
}

test('giveBack on an item the store does not have returns the same stock', () => {
  const stock = shelf({});
  assert.equal(giveBack(stock, 'fryer', 1), stock);
});

for (const amount of [1, 2, 5]) {
  test(`a loan of ${amount} received then given back restores the count`, () => {
    const stock = { storeId: 's1', items: { fryer: { quantity: 1, minimum: 1, reserved: 0, batch: null } } };
    const back = giveBack(receive(stock, 'fryer', amount), 'fryer', amount);
    assert.equal(back.items.fryer.quantity, 1);
  });
}

// recordCount
const COUNTS = [
  ['beef', { quantity: 0 }, { quantity: 0, minimum: 2 }],
  ['beef', { quantity: 25 }, { quantity: 25, minimum: 2 }],
  ['beef', { quantity: 25, minimum: 8 }, { quantity: 25, minimum: 8 }],
  ['beef', { quantity: 10000 }, { quantity: 10000, minimum: 2 }],
  ['beef', { quantity: 3, minimum: 0 }, { quantity: 3, minimum: 0 }],
  ['beef', { quantity: 4, batch: 'be-209' }, { quantity: 4, batch: 'BE-209', batches: ['BE-209'] }],
  ['beef', { quantity: 4, batch: '  BE 209/A ' }, { quantity: 4, batch: 'BE 209/A', batches: ['BE 209/A'] }],
  ['beef', { quantity: 4, batch: '' }, { quantity: 4, batch: 'BE-201' }],
  ['beef', { quantity: 4, batch: null }, { quantity: 4, batch: 'BE-201' }],
  ['fryer', { quantity: 100 }, { quantity: 100, minimum: 0, batch: null }],
  ['cook', { quantity: 3, minimum: 2 }, { quantity: 3, minimum: 2 }],
  ['order-capacity', { quantity: 1000 }, { quantity: 1000 }],
];
for (const [itemKey, count, expected] of COUNTS) {
  test(`recordCount ${itemKey} ${JSON.stringify(count)}`, () => {
    const stock = shelf({});
    const next = recordCount(stock, itemKey, count);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(next.items[itemKey][key], value, key);
    assert.equal(stock.items.beef.quantity, 10, 'input is not changed');
  });
}

const BAD_COUNTS = [
  ['beef', { quantity: -1 }],
  ['beef', { quantity: Number.NaN }],
  ['beef', { quantity: Infinity }],
  ['beef', { quantity: '5' }],
  ['beef', { quantity: undefined }],
  ['beef', { quantity: 5, minimum: -2 }],
  ['beef', { quantity: 5, minimum: Number.NaN }],
  ['beef', { quantity: 10001 }],
  ['beef', { quantity: 5, minimum: 10001 }],
  ['fryer', { quantity: 101 }],
  ['cook', { quantity: 150 }],
  ['order-capacity', { quantity: 1001 }],
  ['beef', { quantity: 5, batch: 'bad;batch' }],
  ['beef', { quantity: 5, batch: '-BE201' }],
  ['beef', { quantity: 5, batch: 'B'.repeat(41) }],
];
for (const [itemKey, count] of BAD_COUNTS) {
  test(`recordCount refuses ${itemKey} ${JSON.stringify(count)}`, () => {
    assert.throws(() => recordCount(shelf({}), itemKey, count), isInvalid);
  });
}

const LOW = [
  [{ a: { quantity: 1, minimum: 2 } }, true],
  [{ a: { quantity: 2, minimum: 2 } }, false],
  [{ a: { quantity: 9, minimum: 2 }, b: { quantity: 0, minimum: 1 } }, true],
  [{}, false],
];
for (const [items, expected] of LOW) {
  test(`isLow(${JSON.stringify(items)}) is ${expected}`, () => {
    assert.equal(isLow({ items }), expected);
  });
}

const DAY = 24 * 60 * 60 * 1000;
const COUNTED = [
  [undefined, false, true],
  [0, false, true],
  [DAY * 10, DAY * 10 + DAY, false],
  [DAY * 10, DAY * 10 + DAY + 1, true],
  [DAY * 10, DAY * 10 + 60_000, false],
];
for (const [countedAt, now, expected] of COUNTED) {
  test(`needsCount counted ${countedAt} at ${now} is ${expected}`, () => {
    assert.equal(needsCount({ countedAt }, now || DAY), expected);
  });
}
