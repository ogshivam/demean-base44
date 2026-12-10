/** The kinds of notification a person can choose between. `labelKey` is a
 * translate() key — see NotificationPreferences.jsx, the only renderer. */
export const NOTIFICATION_TYPES = [
  { key: "routine", labelKey: "notifTypeRoutine" },
  { key: "now_prompt", labelKey: "notifTypeNowPrompt" },
  { key: "memory_prompt", labelKey: "notifTypeMemoryPrompt" },
  { key: "followup", labelKey: "notifTypeFollowup" },
  { key: "story_review", labelKey: "notifTypeStoryReview" },
  { key: "invitation", labelKey: "notifTypeInvitation" },
  { key: "companion_invite", labelKey: "notifTypeCompanionInvite" },
];

/** The keys, for a validator. Derived, so a new kind cannot be half-added. */
export const NOTIFICATION_TYPE_KEYS = NOTIFICATION_TYPES.map((type) => type.key);

/**
 * Kinds added after people had already saved their preferences.
 *
 * A saved `types` array is a list of what someone kept switched on, out of what
 * they were offered at the time. A kind invented later is missing from every
 * one of those arrays - so reading absence as "switched off" silences a new
 * kind of notification for everyone who ever opened the settings page, forever,
 * and it looks like it works because a brand new care space has no row at all.
 *
 * `invitation` was already in this state before anyone noticed. Remove a key
 * from here once the people who matter have saved their preferences again.
 */
export const KINDS_ADDED_LATER = new Set(["invitation", "companion_invite"]);