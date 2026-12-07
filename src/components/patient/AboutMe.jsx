import { BookOpen, Heart, MapPin, Moon, Sparkles, Users } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";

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
  const { language } = useLanguage();
  const tr = (text, params) => patientText(language, text, params);
  const quiet = [profile?.quiet_start, profile?.quiet_end].filter(Boolean).join(" – ");
  const speaks = profile?.languages || [];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
        <p className="text-lg text-muted-foreground">{tr("This is you, as your family knows you.")}</p>
        <h1 className="mt-2 font-display text-4xl leading-tight text-foreground">
          {profile?.preferred_name || tr("About me")}
        </h1>
        {profile?.familiar_address ? (
          <p className="mt-2 text-2xl text-foreground">{tr("They call you {{name}}", { name: profile.familiar_address })}</p>
        ) : null}
        {profile?.pronunciation ? (
          <p className="mt-2 text-xl text-muted-foreground">{tr("Said like: {{name}}", { name: profile.pronunciation })}</p>
        ) : null}
        {speaks.length ? <p className="mt-3 text-xl text-muted-foreground">{tr("You speak {{languages}}", { languages: speaks.join(", ") })}</p> : null}
      </section>

      <Block icon={BookOpen} title={tr("Your story")}>
        {profile?.background ? <p className="whitespace-pre-line text-xl leading-relaxed">{profile.background}</p> : null}
      </Block>

      <Block icon={Users} title={tr("Your people")}>
        {profile?.important_people ? (
          <p className="whitespace-pre-line text-xl leading-relaxed">{profile.important_people}</p>
        ) : null}
      </Block>

      <Block icon={MapPin} title={tr("Places you know")}>
        <Chips items={profile?.familiar_places} />
      </Block>

      <Block icon={Heart} title={tr("Things you enjoy")}>
        <Chips items={profile?.interests} />
      </Block>

      <Block icon={Sparkles} title={tr("What feels good to talk about")}>
        <Chips items={profile?.comforting_topics} />
      </Block>

      <Block icon={Moon} title={tr("Your day")}>
        {profile?.preferred_routine ? (
          <p className="whitespace-pre-line text-xl leading-relaxed">{profile.preferred_routine}</p>
        ) : null}
        {quiet ? <p className="text-lg text-muted-foreground">{tr("Quiet hours: {{hours}}", { hours: quiet })}</p> : null}
      </Block>
    </div>
  );
}
