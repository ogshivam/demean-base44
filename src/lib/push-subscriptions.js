export async function listEnabledPushSubscriptions(db, careSpaceId, userId) {
  const page = await db.PushSubscription.filter(
    { care_space_id: careSpaceId, user_id: userId, enabled: true },
    { limit: 200 },
  );
  return page.items || [];
}
