import test from "node:test";
import assert from "node:assert/strict";
import { settleStoryReviewNotice } from "../src/lib/server/story-review-notice.server.js";

function fixture() {
  const row = { id: "story", care_space_id: "space", contributor_user_id: "person", review_notice_state: "pending", review_notice_key: "review-1" };
  const entity = { get: async () => ({ ...row }), updateMany: async (filter, update) => {
    if (Object.entries(filter).some(([key, value]) => typeof value === "string" && row[key] !== value)) return { updated: 0 };
    Object.assign(row, update.$set); return { updated: 1 };
  } };
  return { row, entity };
}
test("failed story-review notice remains retryable and a later attempt completes it", async () => {
  const { row, entity } = fixture();
  assert.equal(await settleStoryReviewNotice(entity, row, async () => { throw new Error("offline"); }), false);
  assert.equal(row.review_notice_state, "pending");
  assert.equal(await settleStoryReviewNotice(entity, { ...row }, async () => {}), true);
  assert.equal(row.review_notice_state, "sent");
});
test("a superseded review does not send a stale notice", async () => {
  const { row, entity } = fixture();
  const stale = { ...row }; row.review_notice_key = "review-2";
  let called = false;
  assert.equal(await settleStoryReviewNotice(entity, stale, async () => { called = true; }), false);
  assert.equal(called, false);
});
test("an explicit notification opt-out is recorded without retrying it", async () => {
  const { row, entity } = fixture();
  assert.equal(await settleStoryReviewNotice(entity, row, async () => "suppressed"), true);
  assert.equal(row.review_notice_state, "suppressed");
});
