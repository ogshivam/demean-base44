/**
 * The vocabulary of an erasure request, shared by the person asking, the
 * administrator reviewing it and the server enforcing the transitions.
 *
 * Nothing in this file deletes anything. It only decides what a status means,
 * what may happen next, and how it is described in plain words.
 */

export const STATUS = {
  submitted: {
    label: "Request received",
    tone: "pending",
    explanation: "Your request has been received. Nothing has been deleted. Someone must review it first.",
  },
  under_review: {
    label: "Under review",
    tone: "info",
    explanation: "An administrator is reviewing your request. Nothing has been deleted yet.",
  },
  awaiting_verification: {
    label: "Verification needed",
    tone: "pending",
    explanation:
      "More information is needed before this can go further — usually proof of who you are or of your authority to ask for this.",
  },
  approved: {
    label: "Approved",
    tone: "info",
    explanation: "The request was approved. The erasure has not been carried out yet.",
  },
  in_progress: {
    label: "Erasure in progress",
    tone: "info",
    explanation: "Deletion has started but has not been confirmed as complete.",
  },
  completed: {
    label: "Erasure completed",
    tone: "done",
    explanation: "The erasure was carried out and checked.",
  },
  rejected: {
    label: "Not approved",
    tone: "alert",
    explanation: "The request was not approved. Nothing was deleted.",
  },
  cancelled: {
    label: "Cancelled",
    tone: "muted",
    explanation: "You cancelled this request. Nothing was deleted.",
  },
};

export const STATUS_KEYS = Object.keys(STATUS);
export const TERMINAL = ["completed", "rejected", "cancelled"];

export const isTerminal = (status) => TERMINAL.includes(status);

export const statusOf = (status) => STATUS[status] || STATUS.submitted;

/** A request may be withdrawn by the person who made it while it is still open. */
export const canCancel = (status) => ["submitted", "under_review", "awaiting_verification"].includes(status);

/**
 * Who is this person, relative to the information they are asking about?
 *
 * A family relationship is never treated as authority on its own: anything that
 * is not the person themselves or the owner of the care space is marked
 * unclear, which forces a human decision rather than a deletion.
 */
export function authorityFor({ role, scope }) {
  if (scope === "account") return "self";
  if (role === "owner") return "owner";
  if (role === "patient") return "subject";
  return "unclear";
}

export const AUTHORITY = {
  self: "The person asking is asking about their own account",
  subject: "The person asking is the person this care space is about",
  owner: "The person asking owns this care space",
  unclear: "It is not yet established that this person may ask for this",
};

/**
 * The actions an administrator may take, given the request's status.
 * `complete` is deliberately separate from `approve`: approving is a decision,
 * carrying it out is a second, confirmed action.
 */
export function nextActions(request) {
  if (!request || isTerminal(request.status)) return [];
  const actions = [];
  const needsAuthority = request.authority === "unclear" && !request.verified_at;

  if (request.status === "submitted") {
    actions.push({ action: "review", label: "Start review" });
  }
  if (["submitted", "under_review", "awaiting_verification"].includes(request.status)) {
    if (needsAuthority) {
      actions.push({ action: "confirm_authority", label: "Confirm authority", requiresNote: true });
    }
    actions.push({
      action: "verify",
      label: request.status === "awaiting_verification" ? "Update the verification note" : "Ask for verification",
      requiresNote: true,
    });
    actions.push({ action: "reject", label: "Do not approve", requiresNote: true });
  }
  const mayApprove =
    ["under_review", "awaiting_verification"].includes(request.status) &&
    (request.authority !== "unclear" || !!request.verified_at);
  if (mayApprove) actions.push({ action: "approve", label: "Approve" });
  if (request.status === "approved") {
    actions.push({ action: "complete", label: "Carry out the erasure", requiresConfirmation: true });
  }
  return actions;
}

/** A plain description of what an erasure covers, used in the UI and in reports. */
export const SCOPE_COPY = {
  account: {
    label: "My account only",
    summary: "Your name, email address and access to this care space.",
    detail:
      "Your membership ends immediately and the personal details on it are cleared. Memories, photographs, recordings and reminders stay where they are — they belong to the care space and to everyone in it.",
  },
  care_space: {
    label: "The whole care space",
    summary: "Everything this care space holds, for everyone in it.",
    detail:
      "This covers every memory, photograph, recording, reminder, routine and note in the care space, for every member. It cannot be undone, and it removes other people's shared memories too.",
  },
};

/** The status a completion must report, so the UI never guesses. */
export function completionCopy({ scope, counts }) {
  const list = Object.entries(counts || {})
    .filter(([, value]) => value > 0)
    .map(([name, value]) => `${value} ${name}`)
    .join(", ");
  return scope === "account"
    ? `Personal details cleared and access revoked. Shared content was kept: ${list || "nothing else was present"}.`
    : `Care space content deleted: ${list || "nothing was present"}.`;
}