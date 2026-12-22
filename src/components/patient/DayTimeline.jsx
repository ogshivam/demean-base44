import { BellRing, Check, HandHeart, Sunrise, Timer } from "lucide-react";
import { Image } from "@/components/ui/image";
import { formatInstantTime12, formatTime12 } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";
import { canAcknowledgeAt } from "@/lib/recurrence";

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

// Keys only. The `label` field held English that nothing rendered - the
// headings come from t(section.key) - so it was a translated string waiting to
// be reintroduced by anyone who trusted it.
const SECTIONS = [{ key: "now" }, { key: "next" }, { key: "later" }];

function DayItem({ item, url, busy, minutes, onDone, onSnooze, onHelp, onGuided }) {
  const { t } = useLanguage();
  return (
    <li
      className={cn(
        "rounded-3xl border bg-card p-6",
        item.done ? "border-primary/25 bg-primary/[0.04]" : "border-border",
        item.resting && !item.done ? "opacity-70" : null,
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
      ) : item.resting ? (
        <p className="mt-4 text-lg font-medium text-muted-foreground">
          {t("comingBackAt", { time: formatInstantTime12(item.snoozed_until) })}
        </p>
      ) : item.canAct === false ? null : (
        <>
          {item.actionable === false || (item.kind === "reminder" && !canAcknowledgeAt(item.time_of_day, minutes)) ? null : item.guided ? (
            // Guided routines step through their own confirmation instead of
            // the one-tap "Done" button, so completion always goes through an
            // explicit, per-step screen.
            <button
              type="button"
              onClick={() => onGuided(item)}
              disabled={busy}
              aria-label={`${t("enterGuidedMode")}: ${item.title}`}
              className="mt-5 flex min-h-[4rem] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-xl font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {t("enterGuidedMode")}
            </button>
          ) : (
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

export default function DayTimeline({ items, minutes, urls = {}, busy = false, onDone, onSnooze, onHelp, onGuided }) {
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
            {/* "Now", "Next", "Later today". This was text-sm, uppercase, wide
                tracked and muted - the quietest text on the screen a confused
                person reads first. It is the heading it always was. */}
            <h3 className="text-2xl font-semibold text-foreground">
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
                  onDone={onDone}
                  onSnooze={onSnooze}
                  onHelp={onHelp}
                  onGuided={onGuided}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
