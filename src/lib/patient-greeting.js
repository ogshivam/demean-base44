/** Only a reviewed profile may supply a name on the patient's screen. */
export function patientGreetingName(profile, canViewContacts) {
  return canViewContacts && profile?.profile_reviewed_at ? profile.preferred_name?.trim() || null : null;
}

/** A missing permission is not evidence that the care profile needs setup. */
export function careProfileReviewState(profile, canViewContacts) {
  if (!canViewContacts) return null;
  if (!profile) return "missing";
  if (!profile.profile_reviewed_at || !profile.preferred_name?.trim()) return "needs_review";
  return null;
}

export function formatPatientGreeting(greeting, name) {
  return name ? `${greeting}, ${name}.` : `${greeting}.`;
}
