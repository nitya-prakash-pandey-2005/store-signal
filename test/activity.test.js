import test from 'node:test';
import assert from 'node:assert/strict';
import { recentActivity } from '../src/domain/activity.js';

test('tells the story of a transfer, newest first', () => {
  const events = recentActivity({
    stores: [{ id: 'a', area: 'Kothrud' }, { id: 'b', area: 'Baner' }],
    requests: [{
      id: 'r', issueKey: 'QFS-1', storeId: 'a', donorId: 'b', itemKey: 'paneer', quantity: 5,
      history: [{ status: 'OPEN', at: 1 }, { status: 'WAITING_FOR_STORE', at: 2 }, { status: 'SENT', at: 3 }],
    }],
    incidents: [], reports: [],
  });
  assert.deepEqual(events.map((e) => e.text), ['Baner sent 5 kg of paneer to Kothrud', 'Kothrud asked for 5 kg of paneer']);
});
