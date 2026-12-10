/**
 * The vocabulary of an erasure request, shared by the person asking, the
 * administrator reviewing it and the server enforcing the transitions.
 *
 * Nothing in this file deletes anything. It only decides what a status means,
 * what may happen next, and how it is described in plain words.
 */

// label/explanation hold locale key names, not English text: every caller
// renders them with t(copy.label) / t(copy.explanation) (see useLanguage()).
export const STATUS = {
  submitted: {
    label: "statusSubmittedLabel",
    tone: "pending",
    explanation: "statusSubmittedExplanation",
  },
  under_review: {
    label: "statusUnderReviewLabel",
    tone: "info",
    explanation: "statusUnderReviewExplanation",
  },
  awaiting_verification: {
    label: "statusAwaitingVerificationLabel",
    tone: "pending",
    explanation: "statusAwaitingVerificationExplanation",
  },
  approved: {
    label: "statusApprovedLabel",
    tone: "info",
    explanation: "statusApprovedExplanation",
  },
  in_progress: {
    label: "statusInProgressLabel",
    tone: "info",
    explanation: "statusInProgressExplanation",
  },
  completed: {
    label: "statusCompletedLabel",
    tone: "done",
    explanation: "statusCompletedExplanation",
  },
  rejected: {
    label: "statusRejectedLabel",
    tone: "alert",
    explanation: "statusRejectedExplanation",
  },
  cancelled: {
    label: "statusCancelledLabel",
    tone: "muted",
    explanation: "statusCancelledExplanation",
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

// Values are locale key names; render with t(AUTHORITY[authority]).
export const AUTHORITY = {
  self: "authoritySelf",
  subject: "authoritySubject",
  owner: "authorityOwner",
  unclear: "authorityUnclear",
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

  // label holds a locale key name; render with t(action.label).
  if (request.status === "submitted") {
    actions.push({ action: "review", label: "actionStartReview" });
  }
  if (["submitted", "under_review", "awaiting_verification"].includes(request.status)) {
    if (needsAuthority) {
      actions.push({ action: "confirm_authority", label: "actionConfirmAuthority", requiresNote: true });
    }
    actions.push({
      action: "verify",
      label: request.status === "awaiting_verification" ? "actionUpdateVerificationNote" : "actionAskForVerification",
      requiresNote: true,
    });
    actions.push({ action: "reject", label: "actionDoNotApprove", requiresNote: true });
  }
  const mayApprove =
    ["under_review", "awaiting_verification"].includes(request.status) &&
    (request.authority !== "unclear" || !!request.verified_at);
  if (mayApprove) actions.push({ action: "approve", label: "approveAction" });
  if (request.status === "approved") {
    actions.push({ action: "complete", label: "actionCarryOutErasure", requiresConfirmation: true });
  }
  return actions;
}

/**
 * A plain description of what an erasure covers, used in the UI and in reports.
 * label/detail hold locale key names; render with t(copy.label) / t(copy.detail).
 */
export const SCOPE_COPY = {
  account: {
    label: "accountOnlyLabel",
    detail: "accountOnlyScopeDetail",
  },
  care_space: {
    label: "careSpaceWholeLabel",
    detail: "careSpaceScopeDetail",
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