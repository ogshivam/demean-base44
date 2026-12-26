import { Link } from "@tanstack/react-router";
import { Images, MessageCircle } from "lucide-react";
import { Image } from "@/components/ui/image";
import { initials } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

/** A face, a relationship, the memories you share — and a way to ask about them. */
export default function PersonCard({ person }) {
  const { t } = useLanguage();
  const firstName = (person.full_name || "").split(" ")[0] || person.full_name;

  return (
    <li className="rounded-3xl border border-border bg-card px-6 py-5">
      <div className="flex items-center gap-5">
        {person.photo_url ? (
          <Image src={person.photo_url} alt={person.full_name} className="h-16 w-16 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xl text-foreground">
            {initials(person.full_name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="break-words text-2xl font-medium text-foreground">{person.full_name}</p>
          <p className="mt-0.5 text-lg capitalize text-muted-foreground">
            {person.relation || (person.role === "owner" ? t("navGroupFamily") : t("someoneClose"))}
          </p>
        </div>
      </div>

      {person.voice_url ? (
        <audio controls preload="none" src={person.voice_url} className="mt-4 w-full" aria-label={t("voiceNoteFrom", { name: person.full_name })} />
      ) : null}

      {person.memory_count ? (
        <p className="mt-4 flex items-center gap-2 text-base text-muted-foreground">
          <Images className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
          {person.memory_count === 1 ? "1 memory together" : `${person.memory_count} memories together`}
        </p>
      ) : null}

      <Link
        to="/patient/companion"
        search={{ q: `Tell me about ${firstName}` }}
        className="mt-4 flex min-h-[3.25rem] items-center justify-center gap-2 rounded-2xl border border-border px-4 text-lg font-medium text-foreground transition-colors hover:border-primary/40"
      >
        <MessageCircle className="h-5 w-5 text-primary" strokeWidth={1.7} aria-hidden="true" />
        {t("tellMeAboutName", { name: firstName })}
      </Link>
    </li>
  );
}