/**
 * The spoken companion's own settings row, and the one name a call opens with.
 *
 * Shared by the companion's server functions and by the Today payload, so the
 * schedule is read the same way wherever it is needed.
 */

export const scheduleDefaults = {
  enabled: false,
  voice_enabled: false,
  time_of_day: "10:00",
  days_of_week: [0, 1, 2, 3, 4, 5, 6],
  quiet_start: "21:00",
  quiet_end: "07:00",
  patient_opt_out: false,
  invite_enabled: false,
  invite_time: "10:00",
};

export async function scheduleFor(base44, careSpaceId) {
  const rows = await base44.asServiceRole.entities.CheckInSchedule.filter(
    { care_space_id: careSpaceId },
    { limit: 1 },
  );
  return { ...scheduleDefaults, ...(rows.items?.[0] || {}) };
}

export async function preferredName(base44, careSpaceId) {
  const rows = await base44.asServiceRole.entities.PatientProfile.filter(
    { care_space_id: careSpaceId },
    { limit: 1 },
  );
  const profile = rows.items?.[0] || {};
  return profile.profile_reviewed_at ? (profile.preferred_name || profile.full_name || "").trim() : "";
}