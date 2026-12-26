import { BookOpen, Heart, MapPin, Moon, Sparkles, Users } from "lucide-react";
import { useLanguage } from "@/lib/language";

function Block({ icon: Icon, title, children }) {
  if (!children) return null;
  return (
    <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
          <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <h2 className="font-display text-2xl text-foreground">{title}</h2>
      </div>
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function Chips({ items }) {
  if (!items?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="rounded-full border border-border bg-secondary/60 px-4 py-2 text-lg text-foreground">
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * The patient's own page: the things their family has written about them, in
 * large, calm type. Only the parts that are theirs to read arrive here — the
 * care team's private guidance never does.
 */
export default function AboutMe({ profile }) {
  const { t } = useLanguage();
  const quiet = [profile?.quiet_start, profile?.quiet_end].filter(Boolean).join(" – ");
  const speaks = profile?.languages || [];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
        <p className="text-lg text-muted-foreground">{t("thisIsYou")}</p>
        <h1 className="mt-2 font-display text-4xl leading-tight text-foreground">
          {profile?.preferred_name || t("aboutMe")}
        </h1>
        {profile?.familiar_address ? (
          <p className="mt-2 text-2xl text-foreground">{t("theyCallYou", { name: profile.familiar_address })}</p>
        ) : null}
        {profile?.pronunciation ? (
          <p className="mt-2 text-xl text-muted-foreground">{t("saidLike", { text: profile.pronunciation })}</p>
        ) : null}
        {speaks.length ? <p className="mt-3 text-xl text-muted-foreground">{t("youSpeak", { list: speaks.join(", ") })}</p> : null}
      </section>

      <Block icon={BookOpen} title={t("yourStory")}>
        {profile?.background ? <p className="whitespace-pre-line text-xl leading-relaxed">{profile.background}</p> : null}
      </Block>

      <Block icon={Users} title={t("yourPeople")}>
        {profile?.important_people ? (
          <p className="whitespace-pre-line text-xl leading-relaxed">{profile.important_people}</p>
        ) : null}
      </Block>

      <Block icon={MapPin} title={t("placesYouKnow")}>
        <Chips items={profile?.familiar_places} />
      </Block>

      <Block icon={Heart} title={t("thingsYouEnjoy")}>
        <Chips items={profile?.interests} />
      </Block>

      <Block icon={Sparkles} title={t("goodToTalkAbout")}>
        <Chips items={profile?.comforting_topics} />
      </Block>

      <Block icon={Moon} title={t("yourDay")}>
        {profile?.preferred_routine ? (
          <p className="whitespace-pre-line text-xl leading-relaxed">{profile.preferred_routine}</p>
        ) : null}
        {quiet ? <p className="text-lg text-muted-foreground">{t("quietHoursAre", { hours: quiet })}</p> : null}
      </Block>
    </div>
  );
}