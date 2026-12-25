import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/lib/language";

/** The story of a life, in the family's own words. */
export default function ProfileBackgroundCard({ form, set, disabled }) {
  const { t } = useLanguage();
  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <h2 className="font-display text-xl text-foreground">{t("theirLife")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        {t("sharedWithThePatientAndRead")}
      </p>

      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="profile-background">{t("aShortBackground")}</Label>
          <Textarea
            id="profile-background"
            rows={3}
            maxLength={1200}
            placeholder={t("grewUpInKolhapurTaughtPrimary")}
            value={form.background ?? ""}
            onChange={(event) => set("background")(event.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-people">{t("importantPeopleAndRelationships")}</Label>
          <Textarea
            id="profile-people"
            rows={3}
            maxLength={800}
            placeholder={t("meeraIsHerElderDaughterArjun")}
            value={form.important_people ?? ""}
            onChange={(event) => set("important_people")(event.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="profile-places">{t("familiarPlaces")}</Label>
            <Input
              id="profile-places"
              maxLength={240}
              placeholder={t("kolhapurTheTempleTheGarden")}
              value={form.familiar_places ?? ""}
              onChange={(event) => set("familiar_places")(event.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-interests">{t("interests")}</Label>
            <Input
              id="profile-interests"
              maxLength={240}
              placeholder={t("gardeningBhajansCooking")}
              value={form.interests ?? ""}
              onChange={(event) => set("interests")(event.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-comforting">{t("comfortingTopics")}</Label>
            <Input
              id="profile-comforting"
              maxLength={240}
              placeholder={t("herGrandchildrenTheMonsoon")}
              value={form.comforting_topics ?? ""}
              onChange={(event) => set("comforting_topics")(event.target.value)}
              disabled={disabled}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t("separateTheseListsWithCommas")}</p>
      </div>
    </section>
  );
}