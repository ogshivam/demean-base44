/**
 * Dictionary keys for values the server stores as English identifiers. A
 * screen printed `owner` or `pending` straight from the record, capitalised
 * with CSS, which no language file could reach. An unknown value falls back to
 * itself with underscores opened up, so a new role is readable, not blank.
 */
const ROLE_KEYS = { owner: "roleOwner", caregiver: "caregiver", contributor: "contributor", patient: "rolePatient" };
const INVITATION_KEYS = {
  pending: "waitingForAReply",
  accepted: "inviteAccepted",
  revoked: "inviteRevoked",
  expired: "inviteExpired",
};

const label = (keys) => (t, value) => (keys[value] ? t(keys[value]) : String(value || "").replace(/_/g, " "));

export const roleLabel = label(ROLE_KEYS);
export const invitationStatusLabel = label(INVITATION_KEYS);
