import test from 'node:test';
import assert from 'node:assert/strict';
import { recentActivity } from '../src/domain/activity.js';

test('tells the story of a transfer, newest first', () => {
  const events = recentActivity({
    stores: [{ id: 'a', area: 'Kenwood' }, { id: 'b', area: 'Bridgeport' }],
    requests: [{
      id: 'r', issueKey: 'SIG-1', storeId: 'a', donorId: 'b', itemKey: 'beef', quantity: 5,
      history: [{ status: 'OPEN', at: 1 }, { status: 'WAITING_FOR_STORE', at: 2 }, { status: 'SENT', at: 3 }],
    }],
    incidents: [], reports: [],
  });
  assert.deepEqual(events.map((e) => e.text), ['Bridgeport sent 5 lb of beef to Kenwood', 'Kenwood asked for 5 lb of beef']);
});
