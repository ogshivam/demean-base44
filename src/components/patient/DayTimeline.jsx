import { BellRing, CalendarX, Check, HandHeart, Sunrise, Timer } from "lucide-react";
import { Image } from "@/components/ui/image";
import { formatInstantTime12, formatTime12 } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";
import { canAcknowledgeAt } from "@/lib/recurrence";
import { bucketDay } from "@/lib/dayBuckets";

// Keys only. The `label` field held English that nothing rendered - the
// headings come from t(section.key) - so it was a translated string waiting to
// be reintroduced by anyone who trusted it.
const SECTIONS = [{ key: "now" }, { key: "next" }, { key: "later" }];

function DayItem({ item, url, busy, minutes, onDone, onSnooze, onHelp, onGuided, onNotToday }) {
  const { t } = useLanguage();
  // A reminder too far ahead to be marked done: say when it is for, instead of
  // offering "remind me later" for something that has not come round yet.
  const notYet = item.kind === "reminder" && !canAcknowledgeAt(item.time_of_day, minutes);
  const doneButton = item.actionable === false || notYet ? null : (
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
  );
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
        <>
          <p className="mt-4 text-lg font-medium text-muted-foreground">
            {t("comingBackAt", { time: formatInstantTime12(item.snoozed_until) })}
          </p>
          {/* Put off, then done after all: it can still be said so. */}
          {item.canAct === false || item.guided ? null : doneButton}
        </>
      ) : item.canAct === false ? null : notYet ? (
        <>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            {t("reminderForLater", { time: formatTime12(item.time_of_day) })}
          </p>
          <button
            type="button"
            onClick={() => onHelp(item)}
            disabled={busy}
            className="mt-3 flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl border border-border px-4 text-base font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
          >
            <HandHeart className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("askHelp")}
          </button>
        </>
      ) : (
        <>
          {item.actionable === false ? null : item.guided ? (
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
            doneButton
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
          {/* Declining is the person's own choice to make. It is not offered on
              a reminder the family marked important, and it sets aside today
              only — a repeating reminder is back on its next day. */}
          {item.kind === "reminder" && item.priority !== "high" && onNotToday ? (
            <button
              type="button"
              onClick={() => onNotToday(item)}
              disabled={busy}
              className="mt-2 flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60"
            >
              <CalendarX className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              {t("vcNotToday")}
            </button>
          ) : null}
        </>
      )}
    </li>
  );
}

export default function DayTimeline({ items, minutes, urls = {}, busy = false, onDone, onSnooze, onHelp, onGuided, onNotToday }) {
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
                  onNotToday={onNotToday}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
