/**
 * The permission vocabulary shared by the browser (to hide what a person cannot
 * do) and the server (to enforce it). The server is the only authority: the
 * client copy exists purely so buttons are not shown where they would fail.
 */
export const canOpenCaregiverDashboard = (role) => role === "owner" || role === "caregiver";
export const canOpenPatientToday = (role) => role === "patient" || canOpenCaregiverDashboard(role);

/**
 * How many care spaces one account may own. A family rarely needs more than
 * two or three; the ceiling exists so a script holding one session cannot
 * create them without end.
 */
export const MAX_OWNED_SPACES = 5;
export const canOwnAnotherSpace = (memberships = []) =>
  memberships.filter((member) => member.role === "owner").length < MAX_OWNED_SPACES;

export const RESOURCES = {
  memories: {
    label: "Memories",
    description: "Photographs, stories and the details around them",
    actions: { view: "View", create: "Add", edit: "Edit", delete: "Delete" },
  },
  /**
   * Stories relatives share. Nothing a contributor writes reaches the patient
   * until a caregiver with `review` has read and published it.
   */
  stories: {
    label: "Family stories",
    description: "Stories relatives share, before a caregiver reviews them",
    actions: { view: "View", create: "Share", review: "Review", request: "Ask for a story" },
  },
  reminders: {
    label: "Reminders",
    description: "Daily routines and one-off reminders",
    actions: { view: "View", create: "Create", edit: "Edit", delete: "Delete", acknowledge: "Mark done" },
  },
  routines: {
    label: "Routines",
    description: "The familiar shape of the day, shown on Today",
    actions: { view: "View", create: "Add", edit: "Edit", delete: "Remove", acknowledge: "Mark done" },
  },
  checkins: {
    label: "Daily check-ins",
    description: "How the day is going, when the patient chooses to share it",
    actions: { view: "View", create: "Check in", update: "Manage check-ins" },
  },
  priority: {
    label: "Priority board",
    description: "What needs a caregiver's attention next",
    actions: { view: "View", create: "Add", edit: "Edit", delete: "Remove" },
  },
  /**
   * What a relative has written down about how the person is doing — memory,
   * mood, sleep, appetite, mobility, how much help a day needed. Its own
   * resource for the same reason as the address and the medicines: notes about
   * someone's decline are a different kind of trust from a shared mood, and
   * the person they are about never sees them. Never granted by default.
   */
  observations: {
    label: "Caregiver observations",
    description: "Dated notes the family keeps about how the person is doing, and the help a day needed",
    actions: { view: "View", create: "Add", edit: "Edit", delete: "Remove" },
  },
  /**
   * Caring tasks assigned to a named family member. Assigning one is a grant
   * action; accepting, declining, completing or handing one off is never
   * gated by a grant - it is always open to whoever the task is assigned to,
   * the same way acknowledging a reminder is open to the patient it is for.
   */
  responsibilities: {
    label: "Responsibilities",
    description: "Caring tasks assigned to family members, and their progress",
    actions: { view: "View", create: "Assign", edit: "Edit", delete: "Remove" },
  },
  /**
   * The home address and trusted phone numbers. Its own resource on purpose:
   * reading someone's address is a different kind of trust from reading their
   * photographs, so it is granted separately and checked on every read and write.
   */
  contacts: {
    label: "Help & contacts",
    description: "The home address and the trusted phone numbers the patient may see",
    actions: { view: "View", create: "Add", edit: "Edit", delete: "Remove" },
  },
  /**
   * What the family has recorded about the person's health — conditions,
   * allergies, medicines. A record the care team keeps and checks, never advice,
   * and a different kind of trust from photographs, so it is granted separately.
   */
  health: {
    label: "Health information",
    description: "Conditions, allergies and medicines the family keeps, and what the patient may see",
    actions: { view: "View", create: "Add", edit: "Edit", delete: "Remove" },
  },
  activity: {
    label: "Recent activity",
    description: "A short, readable feed of what has changed",
    actions: { view: "View" },
  },
  /**
   * The five cognitive engagement activities — photos, objects, story recall,
   * sequencing, matching. Participation is participation: nothing here is ever
   * a score or a measure of progression, so the only actions are offering the
   * activities and taking part in them.
   */
  activities: {
    label: "Activities",
    description: "Short, unhurried activities for the patient — never scored, never timed",
    actions: { view: "View", create: "Take part" },
  },
  audit: {
    label: "Audit history",
    description: "The complete recorded history of this care space",
    actions: { view: "View" },
  },
  invitations: {
    label: "Invitations",
    description: "Invite trusted people and cancel pending links",
    actions: { view: "View", create: "Invite", revoke: "Revoke" },
  },
  consent: {
    label: "Consent",
    description: "Who agreed to what, and when",
    actions: { view: "View", manage: "Record" },
  },
  /**
   * Taking a copy of the care space out of Demean is a permission of its own.
   * Viewing memories never implies it, and it is never granted by default.
   */
  export: {
    label: "Data export",
    description: "Download a copy of this care space — memories, photographs, recordings and reminders",
    actions: { create: "Export" },
  },
};

export const RESOURCE_KEYS = Object.keys(RESOURCES);

/**
 * What the patient may do, regardless of any grant. Deliberately tiny.
 *
 * A patient may add a memory of their own — that is the point of the product —
 * but they can never edit or remove one, and nothing here opens administration,
 * invitations, permissions or the audit trail. Their writing lands in the same
 * care space as everything else, so only people already trusted with it see it.
 */
const PATIENT_ACTIONS = {
  memories: ["view", "create"],
  reminders: ["view", "acknowledge"],
  routines: ["view", "acknowledge"],
  checkins: ["view", "create"],
  contacts: ["view"],
  health: ["view"],
  activities: ["view", "create"],
};

/**
 * A contributor may share a story and read back their own submissions — nothing
 * else. Their own submissions are scoped on the server by membership, and they
 * never reach administration, reminders, routines, exports or other people's work.
 */
const CONTRIBUTOR_ACTIONS = {
  stories: ["view", "create"],
};

/** A sensible starting set for a new caregiver — view-only, nothing destructive. */
export const DEFAULT_CAREGIVER_GRANTS = [
  { resource_type: "memories", allowed_actions: ["view"] },
  { resource_type: "reminders", allowed_actions: ["view"] },
  { resource_type: "stories", allowed_actions: ["view", "review", "request"] },
  { resource_type: "checkins", allowed_actions: ["view"] },
  { resource_type: "contacts", allowed_actions: ["view"] },
  { resource_type: "health", allowed_actions: ["view"] },
  { resource_type: "activities", allowed_actions: ["view"] },
  { resource_type: "responsibilities", allowed_actions: ["view"] },
];

/** The only access a contributor ever gets, whatever an invitation says. */
export const CONTRIBUTOR_GRANTS = [{ resource_type: "stories", allowed_actions: ["view", "create"] }];

export function sanitizeGrants(grants) {
  if (!Array.isArray(grants)) return [];
  return grants
    .map((grant) => {
      const resource = RESOURCES[grant?.resource_type];
      if (!resource) return null;
      const allowed = (grant.allowed_actions || []).filter((action) => resource.actions[action]);
      return allowed.length ? { resource_type: grant.resource_type, allowed_actions: allowed } : null;
    })
    .filter(Boolean);
}

/**
 * `membership` is `{ role, grants: [{ resource_type, allowed_actions }] }`.
 * Deny by default: an unknown role, an unknown resource or an unknown action
 * all resolve to false.
 */
export function canDo(membership, resource, action) {
  if (!membership) return false;
  const definition = RESOURCES[resource];
  if (!definition || !definition.actions[action]) return false;

  if (membership.role === "owner") return true;
  if (membership.role === "patient") return (PATIENT_ACTIONS[resource] || []).includes(action);
  if (membership.role === "contributor") return (CONTRIBUTOR_ACTIONS[resource] || []).includes(action);
  if (membership.role !== "caregiver") return false;

  const grant = (membership.grants || []).find((item) => item.resource_type === resource);
  return !!grant && (grant.allowed_actions || []).includes(action);
}

export function grantsToMap(grants) {
  const map = {};
  (grants || []).forEach((grant) => {
    map[grant.resource_type] = grant.allowed_actions || [];
  });
  return map;
}