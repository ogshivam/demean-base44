import test from 'node:test';
import assert from 'node:assert/strict';
import { expireVoiceSessions } from '../src/lib/server/voice-session-expiry.js';

test('expires only the caller’s sessions whose valid platform expiration has passed', async () => {
  const rows = [
    { id:'expired', status:'in_progress', expires_at:'2026-12-06T08:00:00Z' },
    { id:'live', status:'in_progress', expires_at:'2026-12-06T10:00:00Z' },
    { id:'invalid', status:'in_progress', expires_at:'not-a-date' },
    { id:'missing', status:'in_progress' },
  ];
  const updates = [];
  const entity = { filter: async (query) => { assert.deepEqual(query, {care_space_id:'s', user_id:'u', status:'in_progress'}); return {items:rows}; }, updateMany: async (filter, update) => { updates.push({filter,update}); return {updated:1}; } };
  assert.equal(await expireVoiceSessions(entity, 's', 'u', Date.parse('2026-12-06T09:00:00Z')), 1);
  assert.deepEqual(updates[0].filter, {id:'expired', care_space_id:'s', user_id:'u', status:'in_progress', expires_at:'2026-12-06T08:00:00Z'});
  assert.equal(updates[0].update.$set.status, 'failed');
});
