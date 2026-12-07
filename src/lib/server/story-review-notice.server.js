/** Claim one review notice so a failed attempt can be retried without changing the review. */
export async function settleStoryReviewNotice(entity, story, send, instant = Date.now()) {
  if (!story?.id || !story.review_notice_key || !story.contributor_user_id) return false;
  if (["sent", "suppressed"].includes(story.review_notice_state)) return true;
  const claim = crypto.randomUUID();
  const staleBefore = new Date(instant - 3 * 60_000).toISOString();
  const filter = { id: story.id, review_notice_key: story.review_notice_key };
  const pending = await entity.updateMany({ ...filter, review_notice_state: "pending" }, { $set: { review_notice_state: "sending", review_notice_claim: claim, review_notice_claimed_at: new Date(instant).toISOString() } });
  const acquired = pending?.updated || (await entity.updateMany({ ...filter, review_notice_state: "sending", review_notice_claimed_at: { $lt: staleBefore } }, { $set: { review_notice_claim: claim, review_notice_claimed_at: new Date(instant).toISOString() } }))?.updated;
  if (!acquired) return false;
  const claimed = { ...filter, review_notice_state: "sending", review_notice_claim: claim };
  try {
    const current = await entity.get(story.id);
    if (current?.review_notice_key !== story.review_notice_key || current.review_notice_claim !== claim) return false;
    const outcome = await send(current);
    const saved = await entity.updateMany(claimed, { $set: { review_notice_state: outcome === "suppressed" ? "suppressed" : "sent", review_notice_error: "" } });
    return !!saved?.updated;
  } catch {
    await entity.updateMany(claimed, { $set: { review_notice_state: "pending", review_notice_error: "Notice delivery failed." } }).catch(() => {});
    return false;
  }
}
