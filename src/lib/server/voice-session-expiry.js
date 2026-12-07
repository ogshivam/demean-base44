import { entityPages } from '../entity-pages.js';

/** Close expired records for the authenticated caller. Platform expiry ends the call itself. */
export async function expireVoiceSessions(entity, careSpaceId, userId, instant = Date.now()) {
  let expired = 0;
  const endedAt = new Date(instant).toISOString();
  for await (const session of entityPages(entity, { care_space_id: careSpaceId, user_id: userId, status: 'in_progress' })) {
    const timestamp = Date.parse(session.expires_at || '');
    if (!Number.isFinite(timestamp) || timestamp > instant) continue;
    const result = await entity.updateMany(
      { id: session.id, care_space_id: careSpaceId, user_id: userId, status: 'in_progress', expires_at: session.expires_at },
      { $set: { status: 'failed', ended_at: endedAt, error: 'The voice session expired before it was closed.' } },
    );
    expired += result?.updated || 0;
  }
  return expired;
}

/** A scheduled pass can reconcile rows even when the caller never returns. */
export async function expireAllVoiceSessions(entity, instant = Date.now()) {
  let expired = 0;
  const endedAt = new Date(instant).toISOString();
  for await (const session of entityPages(entity, { status: 'in_progress', expires_at: { $lt: endedAt } })) {
    const timestamp = Date.parse(session.expires_at || '');
    if (!session.id || !session.care_space_id || !session.user_id || !Number.isFinite(timestamp) || timestamp > instant) continue;
    const result = await entity.updateMany(
      { id: session.id, care_space_id: session.care_space_id, user_id: session.user_id, status: 'in_progress', expires_at: session.expires_at },
      { $set: { status: 'failed', ended_at: endedAt, error: 'The voice session expired before it was closed.' } },
    );
    expired += result?.updated || 0;
  }
  return expired;
}
