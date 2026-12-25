import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/language";

/** Who they are, how they are named, and how to speak with them. */
export default function ProfileBasicsCard({ form, set, disabled }) {
  const { t } = useLanguage();
  const field = (key) => ({
    value: form[key] ?? "",
    onChange: (event) => set(key)(event.target.value),
    disabled,
  });

  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <h2 className="font-display text-xl text-foreground">{t("thePerson")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        {t("shownToThePatientAndUsed")}
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-preferred">{t("whatTheyLikeToBeCalled")}</Label>
          <Input id="profile-preferred" maxLength={60} placeholder={t("margaret")} {...field("preferred_name")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-familiar">{t("whatTheFamilyCallsThem")}</Label>
          <Input id="profile-familiar" maxLength={60} placeholder={t("exampleFamiliarName")} {...field("familiar_address")} />
          <p className="text-xs text-muted-foreground">{t("aFamiliarNameTheCompanionMay")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-full">{t("fullName")}</Label>
          <Input id="profile-full" maxLength={120} placeholder={t("margaretEllis")} {...field("full_name")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-pronunciation">{t("howToSayTheName")}</Label>
          <Input id="profile-pronunciation" maxLength={80} placeholder={t("marGrit")} {...field("pronunciation")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-birth">{t("yearOfBirth")}</Label>
          <Input id="profile-birth" inputMode="numeric" maxLength={4} placeholder="1943" {...field("birth_year")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-town">{t("whereIsHome2")}</Label>
          <Input id="profile-town" maxLength={120} placeholder={t("exampleHomeTown")} {...field("home_town")} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-languages">{t("languagesTheySpeak")}</Label>
          <Input id="profile-languages" maxLength={240} placeholder={t("marathiHindiEnglish")} {...field("languages")} />
          <p className="text-xs text-muted-foreground">{t("separateWithCommasTheCompanionAnswers")}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-speak">{t("howToSpeakWithThem")}</Label>
          <Input
            id="profile-speak"
            maxLength={600}
            placeholder={t("speakSlowlyOneQuestionAtA")}
            {...field("communication_notes")}
          />
        </div>
      </div>
    </section>
  );
}