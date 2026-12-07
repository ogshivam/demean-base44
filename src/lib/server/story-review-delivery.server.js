import { notifyPerson } from "@/lib/server/notify.server";

export async function sendStoryReviewNotice(base44, space, story) {
  const members = await base44.asServiceRole.entities.Member.filter({ care_space_id: space.id, user_id: story.contributor_user_id, status: "active" }, { limit: 1 });
  if (!members.items?.length) return "suppressed";
  const result = await notifyPerson(base44, {
    careSpaceId: space.id, timeZone: space.timezone || "UTC", userId: story.contributor_user_id,
    kind: "story_review", title: "Your story was reviewed", body: "A caregiver has responded to your story.", url: "/contribute", relatedId: story.id, occurrenceKey: story.review_notice_key,
  });
  if (["Notifications are paused.", "That kind is switched off."].includes(result.reason)) return "suppressed";
  if (result.failed > 0 || (result.sent === 0 && result.reason !== "No registered devices.")) throw new Error("Notice not delivered.");
  return "sent";
}
