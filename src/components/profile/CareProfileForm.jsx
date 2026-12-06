import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProfileBasicsCard from "@/components/profile/ProfileBasicsCard";
import ProfileBackgroundCard from "@/components/profile/ProfileBackgroundCard";
import ProfileDayCard from "@/components/profile/ProfileDayCard";
import ProfileNotesCard from "@/components/profile/ProfileNotesCard";
import { saveCareProfile } from "@/lib/fns/care-profile";

const split = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);

const toForm = (profile = {}) => ({
  ...profile,
  birth_year: typeof profile.birth_year === "number" ? String(profile.birth_year) : "",
  languages: (profile.languages || []).join(", "),
  familiar_places: (profile.familiar_places || []).join(", "),
  interests: (profile.interests || []).join(", "),
  comforting_topics: (profile.comforting_topics || []).join(", "),
});

/**
 * One form over the whole care profile. Saving it is the review: the profile
 * only reaches the patient once a caregiver has confirmed it, and the private
 * guidance at the bottom never leaves the care team.
 */
export default function CareProfileForm({ profile, canEdit, onSaved }) {
  const save = useServerFn(saveCareProfile);
  const [form, setForm] = useState(() => toForm(profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (key) => (value) => {
    setSaved(false);
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setError("");
    try {
      await save({
        data: {
          preferred_name: String(form.preferred_name || "").trim(),
          full_name: String(form.full_name || "").trim(),
          pronunciation: String(form.pronunciation || "").trim(),
          birth_year: /^\d{4}$/.test(String(form.birth_year || "")) ? Number(form.birth_year) : undefined,
          home_town: String(form.home_town || "").trim(),
          languages: split(form.languages),
          familiar_address: String(form.familiar_address || "").trim(),
          communication_notes: String(form.communication_notes || "").trim(),
          background: String(form.background || "").trim(),
          about: String(form.about || "").trim(),
          important_people: String(form.important_people || "").trim(),
          familiar_places: split(form.familiar_places),
          interests: split(form.interests),
          comforting_topics: split(form.comforting_topics),
          preferred_routine: String(form.preferred_routine || "").trim(),
          wake_time: form.wake_time || "",
          sleep_time: form.sleep_time || "",
          quiet_start: form.quiet_start || "",
          quiet_end: form.quiet_end || "",
          distress_triggers: String(form.distress_triggers || "").trim(),
          family_help_notes: String(form.family_help_notes || "").trim(),
          caregiver_notes: String(form.caregiver_notes || "").trim(),
        },
      });
      setSaved(true);
      onSaved?.();
    } catch (problem) {
      setError(problem?.message || "That could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const disabled = !canEdit;

  return (
    <form onSubmit={submit} className="space-y-6">
      <ProfileBasicsCard form={form} set={set} disabled={disabled} />
      <ProfileBackgroundCard form={form} set={set} disabled={disabled} />
      <ProfileDayCard form={form} set={set} disabled={disabled} />
      <ProfileNotesCard form={form} set={set} disabled={disabled} />

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {canEdit ? (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-soft backdrop-blur">
          <Button type="submit" disabled={saving || !String(form.preferred_name || "").trim()}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {saving ? "Saving…" : "Save and confirm"}
          </Button>
          {saved ? <p className="text-sm text-success">Saved. This is what the care team and the companion now know.</p> : null}
          <p className="text-xs text-muted-foreground">Saving marks the profile as checked just now.</p>
        </div>
      ) : (
        <p className="rounded-2xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
          You can read this profile but not change it. Ask the owner of this care space to make an edit.
        </p>
      )}
    </form>
  );
}