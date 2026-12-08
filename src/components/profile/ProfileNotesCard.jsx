import { Lock } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/lib/language";

/**
 * Guidance for the people around them. The care team's own notes are the one
 * part of the profile that is never shown to the patient and never read by the
 * companion — the labels say so, because the difference matters.
 */
export default function ProfileNotesCard({ form, set, disabled }) {
  const { t } = useLanguage();
  const textarea = (key, placeholder, rows = 2) => ({
    id: `profile-${key}`,
    rows,
    maxLength: 1200,
    placeholder,
    value: form[key] ?? "",
    onChange: (event) => set(key)(event.target.value),
    disabled,
  });

  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl text-foreground">{t("whatMayHelp")}</h2>
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" aria-hidden="true" />
          {t("careTeamOnly")}
        </span>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        These are for the family and other caregivers. They are not shown on the patient's screen and are not read by the
        companion.
      </p>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="profile-distress_triggers">{t("thingsThatMayCauseDistress")}</Label>
          <Textarea
            id="profile-distress_triggers"
            {...textarea("distress_triggers", "Loud rooms, being rushed, talk of moving house.")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-family_help_notes">{t("howFamilyUsuallyHelps")}</Label>
          <Textarea
            id="profile-family_help_notes"
            {...textarea("family_help_notes", "Meera sits with her in the evening; Arjun calls on Sundays.")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-caregiver_notes">{t("privateCareTeamNotes")}</Label>
          <Textarea
            id="profile-caregiver_notes"
            {...textarea("caregiver_notes", "Anything the care team needs to remember. Never shown to the patient.", 3)}
          />
        </div>
      </div>
    </section>
  );
}