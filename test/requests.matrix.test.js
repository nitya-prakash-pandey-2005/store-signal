import test from 'node:test';
import assert from 'node:assert/strict';
import * as requests from '../src/domain/requests.js';

const { STATUS } = requests;
const STATUSES = Object.values(STATUS);
const KINDS = ['stock', 'equipment', 'staff', 'orders', undefined];
const LOAN_KINDS = ['equipment', 'staff', 'orders'];

// Mirror of the documented workflow. Kept here so the matrix checks the code against an independent copy.
const ALLOWED = {
  OPEN: ['WAITING_FOR_STORE', 'ESCALATED', 'CANCELLED'],
  WAITING_FOR_STORE: ['WAITING_FOR_STORE', 'APPROVED', 'ESCALATED', 'CANCELLED'],
  ESCALATED: ['WAITING_FOR_STORE', 'CANCELLED'],
  APPROVED: ['SENT', 'WAITING_FOR_STORE', 'ESCALATED', 'CANCELLED'],
  SENT: ['RECEIVED'],
  RECEIVED: ['RETURNED'],
  RETURNED: [],
  CANCELLED: [],
};

const base = (status = STATUS.OPEN, over = {}) => ({
  id: 'r1', status, kind: 'equipment', history: [{ status: 'OPEN', at: 0, by: 'u0' }], declinedBy: [], ...over,
});

// Full status x status matrix for a loan (equipment), where RECEIVED is not finished.
for (const from of STATUSES) {
  for (const to of STATUSES) {
    const ok = ALLOWED[from].includes(to);
    test(`moveTo loan ${from} -> ${to} ${ok ? 'succeeds' : 'throws CONFLICT'}`, () => {
      const request = base(from);
      if (ok) {
        const next = requests.moveTo(request, to, { at: 42, by: 'u9' });
        assert.equal(next.status, to);
        assert.equal(next.updatedAt, 42);
        assert.equal(next.history.length, 2);
        assert.deepEqual(next.history[1], { status: to, at: 42, by: 'u9' });
        assert.equal(request.status, from, 'input is not mutated');
        assert.equal(request.history.length, 1, 'input history is not mutated');
      } else {
        assert.throws(() => requests.moveTo(request, to, { at: 42 }), { code: 'CONFLICT', name: 'DomainError' });
      }
    });
  }
}

// Stock requests are finished on receipt, so the RECEIVED row is closed for them.
for (const to of STATUSES) {
  test(`moveTo stock RECEIVED -> ${to} throws CONFLICT (stock is finished on receipt)`, () => {
    assert.throws(() => requests.moveTo(base(STATUS.RECEIVED, { kind: 'stock' }), to, { at: 1 }), { code: 'CONFLICT' });
  });
}

for (const kind of LOAN_KINDS) {
  test(`moveTo ${kind} RECEIVED -> RETURNED succeeds (loan goes back)`, () => {
    const next = requests.moveTo(base(STATUS.RECEIVED, { kind }), STATUS.RETURNED, { at: 3 });
    assert.equal(next.status, STATUS.RETURNED);
  });
}

test('moveTo with no kind treats RECEIVED as finished', () => {
  assert.throws(() => requests.moveTo(base(STATUS.RECEIVED, { kind: undefined }), STATUS.RETURNED, { at: 1 }), { code: 'CONFLICT' });
});

test('moveTo to an unknown status throws CONFLICT', () => {
  assert.throws(() => requests.moveTo(base(STATUS.OPEN), 'SHIPPED', { at: 1 }), { code: 'CONFLICT' });
});

test('moveTo from an unknown status throws CONFLICT', () => {
  assert.throws(() => requests.moveTo(base('LOST'), STATUS.CANCELLED, { at: 1 }), { code: 'CONFLICT' });
});

test('moveTo defaults by to system', () => {
  const next = requests.moveTo(base(), STATUS.CANCELLED, { at: 7 });
  assert.equal(next.history.at(-1).by, 'system');
});

test('moveTo with no options records undefined time and system actor', () => {
  const next = requests.moveTo(base(), STATUS.CANCELLED);
  assert.deepEqual(next.history.at(-1), { status: 'CANCELLED', at: undefined, by: 'system' });
});

test('moveTo keeps a note when given', () => {
  const next = requests.moveTo(base(), STATUS.ESCALATED, { at: 1, note: 'none near' });
  assert.equal(next.history.at(-1).note, 'none near');
});

test('moveTo leaves out an empty note', () => {
  const next = requests.moveTo(base(), STATUS.ESCALATED, { at: 1, note: '' });
  assert.equal(Object.hasOwn(next.history.at(-1), 'note'), false);
});

test('moveTo keeps other request fields', () => {
  const next = requests.moveTo(base(STATUS.OPEN, { quantity: 9, donorId: 'x' }), STATUS.CANCELLED, { at: 1 });
  assert.deepEqual([next.quantity, next.donorId, next.id], [9, 'x', 'r1']);
});

test('moveTo error message names both statuses in words', () => {
  assert.throws(
    () => requests.moveTo(base(STATUS.OPEN), STATUS.SENT, { at: 1 }),
    { message: 'This request is open and cannot be sent.' },
  );
});

test('moveTo chained along the full loan path keeps every step', () => {
  let r = base(STATUS.OPEN);
  for (const s of ['WAITING_FOR_STORE', 'APPROVED', 'SENT', 'RECEIVED', 'RETURNED']) r = requests.moveTo(r, s, { at: 1 });
  assert.deepEqual(r.history.map((h) => h.status), ['OPEN', 'WAITING_FOR_STORE', 'APPROVED', 'SENT', 'RECEIVED', 'RETURNED']);
});

// isFinished, isOnLoan and describeStatus for every status x kind.
for (const status of STATUSES) {
  for (const kind of KINDS) {
    const loan = Boolean(kind) && kind !== 'stock';
    const finished = status === 'RETURNED' || status === 'CANCELLED' || (status === 'RECEIVED' && !loan);
    const onLoan = status === 'RECEIVED' && loan;
    test(`isFinished ${status} / ${kind ?? 'no kind'} is ${finished}`, () => {
      assert.equal(requests.isFinished({ status, kind }), finished);
    });
    test(`isOnLoan ${status} / ${kind ?? 'no kind'} is ${onLoan}`, () => {
      assert.equal(requests.isOnLoan({ status, kind }), onLoan);
    });
    const words = onLoan ? 'on loan' : status.toLowerCase().replaceAll('_', ' ');
    test(`describeStatus ${status} / ${kind ?? 'no kind'} is "${words}"`, () => {
      assert.equal(requests.describeStatus({ status, kind }), words);
    });
  }
}

const LABELS = [
  ['OPEN', 'open'],
  ['WAITING_FOR_STORE', 'waiting for store'],
  ['APPROVED', 'approved'],
  ['SENT', 'sent'],
  ['RECEIVED', 'received'],
  ['RETURNED', 'returned'],
  ['ESCALATED', 'escalated'],
  ['CANCELLED', 'cancelled'],
  ['DECLINED', 'declined'],
  ['A_B_C', 'a b c'],
];
for (const [status, words] of LABELS) {
  test(`label ${status} is "${words}"`, () => assert.equal(requests.label(status), words));
}

test('STATUS is frozen', () => assert.equal(Object.isFrozen(STATUS), true));
test('STATUS has the eight workflow statuses', () => {
  assert.deepEqual(STATUSES, ['OPEN', 'WAITING_FOR_STORE', 'APPROVED', 'SENT', 'RECEIVED', 'RETURNED', 'ESCALATED', 'CANCELLED']);
});

const REPLY = [['critical', 5], ['high', 10], ['medium', 15], ['low', 15], [undefined, 15], [null, 15]];
for (const [severity, minutes] of REPLY) {
  test(`replyMinutes for ${severity ?? String(severity)} severity is ${minutes}`, () => {
    assert.equal(requests.replyMinutes({ severity }), minutes);
  });
}

test('replyMinutes throws for an unknown severity', () => {
  assert.throws(() => requests.replyMinutes({ severity: 'urgent' }), TypeError);
});

// isOverdue boundary for every severity: one ms before is fine, exactly the limit is overdue.
const ASKED = 1_000_000;
for (const [severity, minutes] of REPLY) {
  const limit = minutes * 60 * 1000;
  const name = severity ?? String(severity);
  test(`isOverdue ${name}: 1 ms before ${minutes} min is false`, () => {
    assert.equal(requests.isOverdue({ status: STATUS.WAITING, severity, askedAt: ASKED }, ASKED + limit - 1), false);
  });
  test(`isOverdue ${name}: exactly ${minutes} min is true`, () => {
    assert.equal(requests.isOverdue({ status: STATUS.WAITING, severity, askedAt: ASKED }, ASKED + limit), true);
  });
}

test('isOverdue at the moment of asking is false', () => {
  assert.equal(requests.isOverdue({ status: STATUS.WAITING, severity: 'critical', askedAt: ASKED }, ASKED), false);
});

for (const status of STATUSES.filter((s) => s !== STATUS.WAITING)) {
  test(`isOverdue is false for ${status} even long after asking`, () => {
    assert.equal(requests.isOverdue({ status, severity: 'critical', askedAt: 0 }, 10 * 24 * 3600 * 1000), false);
  });
}

// askNextStore from every status, with and without a donor who covers everything.
const donor = { storeId: 'b', name: 'Bridgeport', coversAll: true, distanceKm: 4 };
for (const from of STATUSES) {
  const loanBase = () => base(from);
  const canWait = ALLOWED[from].includes('WAITING_FOR_STORE');
  test(`askNextStore with donor from ${from} ${canWait ? 'waits for the store' : 'throws CONFLICT'}`, () => {
    if (canWait) {
      const next = requests.askNextStore(loanBase(), [donor], 10);
      assert.deepEqual(
        [next.status, next.donorId, next.distanceKm, next.askedAt, next.history.at(-1).note],
        [STATUS.WAITING, 'b', 4, 10, 'Asked Bridgeport.'],
      );
    } else {
      assert.throws(() => requests.askNextStore(loanBase(), [donor], 10), { code: 'CONFLICT' });
    }
  });
  const canEscalate = ALLOWED[from].includes('ESCALATED');
  test(`askNextStore without donor from ${from} ${canEscalate ? 'escalates' : 'throws CONFLICT'}`, () => {
    if (canEscalate) {
      const next = requests.askNextStore(loanBase(), [], 10);
      assert.deepEqual(
        [next.status, next.donorId, next.askedAt, next.history.at(-1).note],
        [STATUS.ESCALATED, null, null, 'No single store can cover this request.'],
      );
    } else {
      assert.throws(() => requests.askNextStore(loanBase(), [], 10), { code: 'CONFLICT' });
    }
  });
}

test('askNextStore skips candidates that cannot cover everything', () => {
  const partial = { storeId: 'p', name: 'Partial', coversAll: false, distanceKm: 1 };
  const next = requests.askNextStore(base(), [partial, donor], 1);
  assert.equal(next.donorId, 'b');
});

test('askNextStore escalates when only partial candidates exist', () => {
  const partial = { storeId: 'p', name: 'Partial', coversAll: false, distanceKm: 1 };
  assert.equal(requests.askNextStore(base(), [partial], 1).status, STATUS.ESCALATED);
});

test('askNextStore takes the first covering candidate in the given order', () => {
  const near = { ...donor, storeId: 'n', name: 'Near', distanceKm: 1 };
  assert.equal(requests.askNextStore(base(), [near, donor], 1).donorId, 'n');
});

test('askNextStore records the system as the actor', () => {
  assert.equal(requests.askNextStore(base(), [donor], 1).history.at(-1).by, 'system');
});

// decline from every status.
for (const from of STATUSES) {
  const ok = from === STATUS.WAITING;
  test(`decline from ${from} ${ok ? 'records the declining store' : 'throws CONFLICT'}`, () => {
    const request = base(from, { donorId: 'b' });
    if (ok) {
      const next = requests.decline(request, { at: 9, by: 'u2', reason: 'No stock' });
      assert.deepEqual(next.declinedBy, ['b']);
      assert.equal(next.status, STATUS.WAITING, 'status is unchanged');
      assert.equal(next.updatedAt, 9);
      assert.deepEqual(next.history.at(-1), { status: 'DECLINED', at: 9, by: 'u2', note: 'No stock' });
    } else {
      assert.throws(() => requests.decline(request, { at: 9, by: 'u2' }), { code: 'CONFLICT', message: 'This request is not waiting for a store.' });
    }
  });
}

test('decline defaults the reason to Declined', () => {
  const next = requests.decline(base(STATUS.WAITING, { donorId: 'b' }), { at: 1, by: 'u' });
  assert.equal(next.history.at(-1).note, 'Declined');
});

test('decline adds to stores that already declined', () => {
  const next = requests.decline(base(STATUS.WAITING, { donorId: 'c', declinedBy: ['a', 'b'] }), { at: 1, by: 'u' });
  assert.deepEqual(next.declinedBy, ['a', 'b', 'c']);
});

test('decline does not mutate the input', () => {
  const request = base(STATUS.WAITING, { donorId: 'b' });
  requests.decline(request, { at: 1, by: 'u' });
  assert.deepEqual([request.declinedBy.length, request.history.length], [0, 1]);
});
