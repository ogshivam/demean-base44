import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Phone, Wifi, WifiOff } from "lucide-react";
import CompanionCallCard from "@/components/patient/CompanionCallCard";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/AuthContext";
import { bucketDay } from "@/components/patient/DayTimeline";
import { formatDateLong, formatInstantTime12 } from "@/lib/datetime";
import { getHelpAndContacts } from "@/lib/fns/contacts";
import { getToday } from "@/lib/fns/today";
import { useCareSpace } from "@/lib/useCareSpace";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useOfflineCopy } from "@/lib/useOfflineCopy";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/home-display")({
  head: () => ({ meta: [{ title: "Home display — Demean" }] }),
  component: HomeDisplayPage,
});

/**
 * A simplified alternative mode of Today and Moments for a screen left
 * propped up in a room — not a second app and not new hardware. It reads the
 * same data Today already loads, the same offline copy, the same companion
 * call card and the same trusted contacts; it only lays them out larger and
 * plainer, with a clock, a connection state and a freshness time.
 *
 * It never claims to run in the background or keep the screen permanently
 * awake: a browser tab cannot promise either, so the copy says plainly that
 * the device may sleep like any other screen, instead of pretending it won't.
 */
function HomeDisplayPage() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const { data: bootstrap } = useCareSpace();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const {
    data: live,
    isLoading,
    isError,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["today"],
    queryFn: () => getToday(),
    refetchInterval: 300_000,
  });
  const scope = user?.id && bootstrap?.membership ? `${user.id}:${bootstrap.membership.care_space_id}` : null;
  const saved = useOfflineCopy("demean:today", live, scope);
  const data = live || saved?.data || null;

  const { data: contacts } = useQuery({
    queryKey: ["help-contacts"],
    queryFn: () => getHelpAndContacts(),
    staleTime: 5 * 60_000,
  });
  // Three is what fits as a full-size target beside everything else; a longer
  // list on an ambient screen is a list to read rather than a person to call.
  const trusted = (contacts?.contacts || []).filter((contact) => contact.phone).slice(0, 3);

  const coverIds = [
    data?.memory?.cover_asset_id,
    ...(data?.routines || []).map((routine) => routine.cue?.cover_asset_id),
  ].filter(Boolean);
  const urls = useMediaUrls(coverIds);
  const photoId = data?.memory?.cover_asset_id || coverIds[0] || null;

  if (isLoading && !data) {
    return (
      <div className="space-y-6 pt-4">
        <Skeleton className="h-24 w-full rounded-3xl" />
        <Skeleton className="h-72 w-full rounded-3xl" />
      </div>
    );
  }

  if (isError && !data) {
    return (
      <div className="pt-4">
        <p className="rounded-3xl border border-border bg-card px-6 py-10 text-center text-2xl leading-relaxed text-muted-foreground">
          {t("todayUnreachable")}
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="pt-4">
        <p className="rounded-3xl border border-border bg-card px-6 py-10 text-center text-2xl leading-relaxed text-muted-foreground">
          {t("nothingHere")}
        </p>
      </div>
    );
  }

  const minutes = data.minutes ?? 0;
  const items = [
    ...data.reminders.map((reminder) => ({ ...reminder, kind: "reminder", title: reminder.title, done: reminder.acknowledged_today })),
    ...(data.routines || []).map((routine) => ({ ...routine, kind: "routine", title: routine.name, done: routine.done_today })),
  ];
  const { now: current, next } = bucketDay(items, minutes);
  // `bucketDay`'s "now" bucket holds everything due up to 45 minutes ahead,
  // sorted earliest first — its *last* entry is the one closest to the
  // current moment, not its first (which can be hours in the past).
  const currentThing = [...current].reverse().find((item) => !item.done) || current.at(-1) || null;
  const nextThing = next.find((item) => !item.done) || next[0] || null;

  return (
    <div className="space-y-6 pt-2" data-home-display="true">
      {/* Two shapes, both of them this screen's real shape rather than a
          phone layout given more room.

          Portrait, any size: one tall column — clock, what is happening,
          the photograph, who to call. Nothing to scroll past.

          Landscape on anything 840px and wider — a tablet on its side in a
          kitchen, a laptop — splits into two halves that each fill the
          height: time and the plan on the left, the photograph and the two
          ways to reach a person on the right. `landscape:` is a media query,
          so rotating the tablet changes it with no re-render and no flicker.

          Neither shape shows health facts, plays anything on its own, or
          animates: it is a screen propped up in a room, and it has to be
          restful to be in the room with. */}
      <div className="space-y-6 min-[840px]:landscape:grid min-[840px]:landscape:grid-cols-2 min-[840px]:landscape:items-start min-[840px]:landscape:gap-6 min-[840px]:landscape:space-y-0">
        <div className="space-y-6">
          <header className="rounded-3xl border border-border bg-card px-6 py-8 text-center sm:px-8 sm:py-10">
            <p className="font-display text-6xl font-semibold leading-none tabular-nums text-foreground sm:text-7xl md:text-8xl">
              {new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit", hour12: true, timeZone: data.timezone }).format(now)}
            </p>
            <p className="mt-4 text-xl text-muted-foreground sm:text-2xl md:text-3xl">
              {formatDateLong(now, data.timezone, language)}
            </p>
          </header>

          <section className="grid gap-5 sm:grid-cols-2 min-[840px]:landscape:grid-cols-1">
            <div className="rounded-3xl border border-primary/30 bg-primary/[0.05] px-6 py-7 sm:px-7 sm:py-8">
              <p className="text-lg font-semibold uppercase tracking-wide text-primary">{t("now")}</p>
              <p className="mt-3 text-3xl font-medium leading-snug text-foreground md:text-4xl">
                {currentThing ? currentThing.title : t("nothingPlanned")}
              </p>
            </div>
            <div className="rounded-3xl border border-border bg-card px-6 py-7 sm:px-7 sm:py-8">
              <p className="text-lg font-semibold uppercase tracking-wide text-muted-foreground">{t("next")}</p>
              <p className="mt-3 text-3xl font-medium leading-snug text-foreground md:text-4xl">
                {nextThing ? nextThing.title : t("nothingPlanned")}
              </p>
            </div>
          </section>
        </div>

        <div className="space-y-6">
          {photoId && urls[photoId] ? (
            <Image
              src={urls[photoId]}
              alt=""
              className="aspect-[4/3] w-full rounded-3xl object-cover sm:aspect-[16/9]"
            />
          ) : null}

          <CompanionCallCard heading={t("homeDisplayCallAda")} />

          {trusted.length ? (
            <section aria-labelledby="home-display-call-person">
              <h2 id="home-display-call-person" className="text-lg font-semibold text-foreground">
                {t("callTrustedPerson")}
              </h2>
              <ul className="mt-4 space-y-4">
                {trusted.map((contact) => (
                  <li key={contact.id}>
                    <a
                      href={`tel:${contact.phone}`}
                      className="flex min-h-[7rem] w-full items-center gap-5 rounded-3xl border-2 border-border bg-card px-6 py-6 text-left transition-colors hover:border-primary/40"
                    >
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                        <Phone className="h-8 w-8" strokeWidth={1.7} aria-hidden="true" />
                      </span>
                      <span className="font-display text-2xl leading-snug text-foreground">{contact.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 text-base text-muted-foreground">
        {live ? (
          <Wifi className="h-5 w-5 text-primary" strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <WifiOff className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        )}
        <span>{live ? t("connected") : t("offlineNotice")}</span>
        <span aria-hidden="true">·</span>
        <span>
          {t("lastUpdated")} {formatInstantTime12(new Date(dataUpdatedAt || Date.now()).toISOString(), data.timezone)}
        </span>
        <span aria-hidden="true">·</span>
        <span>{t("screenMaySleep")}</span>
      </footer>
    </div>
  );
}