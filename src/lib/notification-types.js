/** The kinds of notification a person can choose between. */
export const NOTIFICATION_TYPES = [
  { key: "routine", label: "Routines and reminders" },
  { key: "now_prompt", label: "A gentle nudge about today" },
  { key: "memory_prompt", label: "A memory for you" },
  { key: "followup", label: "When someone asks for help" },
  { key: "story_review", label: "A family story waiting to be read" },
  { key: "invitation", label: "An invitation to a care space" },
  { key: "companion_invite", label: "An invitation to talk" },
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