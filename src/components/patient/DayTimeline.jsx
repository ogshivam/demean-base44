import { BellRing, Check, HandHeart, Sunrise, Timer } from "lucide-react";
import { Image } from "@/components/ui/image";
import { formatTime12 } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const toMinutes = (value) => {
  const [hours, minutes] = String(value || "09:00").split(":").map(Number);
  return (Number(hours) || 0) * 60 + (Number(minutes) || 0);
};

/** Now, Next, Later today — the order a person actually lives through a day. */
export function bucketDay(items, minutes) {
  const sorted = [...items].sort((a, b) => toMinutes(a.time_of_day) - toMinutes(b.time_of_day));
  const now = [];
  const next = [];
  const later = [];
  let upcoming = 0;

  sorted.forEach((item) => {
    const at = toMinutes(item.time_of_day);
    if (at <= minutes + 45) now.push(item);
    else if (upcoming < 2 && at <= minutes + 240) {
      next.push(item);
      upcoming += 1;
    } else later.push(item);
  });

  return { now, next, later };
}

const SECTIONS = [
  { key: "now", label: "Now" },
  { key: "next", label: "Next" },
  { key: "later", label: "Later today" },
];

function DayItem({ item, url, busy, onDone, onSnooze, onHelp, minutes, timezone }) {
  const { t } = useLanguage();
  const snoozedUntil = item.snoozed_until ? new Date(item.snoozed_until) : null;
  const snoozed = snoozedUntil && Number.isFinite(snoozedUntil.getTime()) && snoozedUntil.getTime() > Date.now();
  return (
    <li
      className={cn(
        "rounded-3xl border bg-card p-6",
        item.done ? "border-primary/25 bg-primary/[0.04]" : "border-border",
      )}
    >
      <div className="flex items-center gap-2 text-lg font-semibold tabular-nums text-primary">
        {item.kind === "routine" ? (
          <Sunrise className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <BellRing className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        )}
        {formatTime12(item.time_of_day)}
      </div>

      <div className="mt-2 flex gap-4">
        {url ? (
          <Image
            src={url}
            alt={item.cue?.title || ""}
            className="h-20 w-20 shrink-0 rounded-2xl object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-medium leading-snug text-foreground">{item.title}</p>
          {item.note ? <p className="mt-1.5 text-lg leading-relaxed text-muted-foreground">{item.note}</p> : null}
          {item.steps?.length ? (
            <ol className="mt-3 space-y-1.5">
              {item.steps.map((step, index) => (
                <li key={`${step}-${index}`} className="flex gap-3 text-xl leading-relaxed text-foreground">
                  <span className="text-muted-foreground">{index + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </div>

      {item.done ? (
        <p className="mt-4 flex items-center gap-2 text-lg font-medium text-primary">
          <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          {t("done")}
        </p>
      ) : snoozed ? (
        <p className="mt-4 text-lg text-muted-foreground">{t("remindLater")}: {new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: timezone || "UTC" }).format(snoozedUntil)}</p>
      ) : item.canAct === false ? null : (
        <>
          {item.actionable === false || (item.kind === "reminder" && toMinutes(item.time_of_day) > minutes) ? null : (
            <button
              type="button"
              onClick={() => onDone(item)}
              disabled={busy}
              aria-label={`${t("doneAction")}: ${item.title}`}
              className="mt-5 flex min-h-[4rem] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-xl font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
              {t("doneAction")}
            </button>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSnooze(item)}
              disabled={busy}
              className="flex min-h-[3.25rem] items-center justify-center gap-2 rounded-2xl border border-border px-4 text-base font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
            >
              <Timer className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              {t("remindLater")}
            </button>
            <button
              type="button"
              onClick={() => onHelp(item)}
              disabled={busy}
              className="flex min-h-[3.25rem] items-center justify-center gap-2 rounded-2xl border border-border px-4 text-base font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
            >
              <HandHeart className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              {t("askHelp")}
            </button>
          </div>
        </>
      )}
    </li>
  );
}

export default function DayTimeline({ items, minutes, timezone, urls = {}, busy = false, onDone, onSnooze, onHelp }) {
  const { t } = useLanguage();
  if (!items.length) {
    return (
      <p className="mt-4 rounded-3xl border border-border bg-card px-6 py-8 text-xl leading-relaxed text-muted-foreground">
        {t("nothingPlanned")}
      </p>
    );
  }

  const buckets = bucketDay(items, minutes);

  return (
    <div className="mt-4 space-y-6">
      {SECTIONS.map((section) => {
        const entries = buckets[section.key];
        if (!entries.length) return null;
        return (
          <section key={section.key} aria-label={t(section.key)}>
            <h3 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              {t(section.key)}
            </h3>
            <ul className="mt-3 space-y-4">
              {entries.map((item) => (
                <DayItem
                  key={item.key}
                  item={item}
                  url={item.cue?.cover_asset_id ? urls[item.cue.cover_asset_id] : ""}
                  busy={busy}
                  minutes={minutes}
                  timezone={timezone}
                  onDone={onDone}
                  onSnooze={onSnooze}
                  onHelp={onHelp}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
