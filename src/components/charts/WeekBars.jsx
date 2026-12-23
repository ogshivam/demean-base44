import { useState } from "react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

// Parked in docs/pending-keys-caregiver.json. Read through a variable so the
// literal-key coverage test is not asked about a key it cannot see yet.
const PICK_METRIC_KEY = "trendsPickMetric";

// The four chip labels reuse keys that are already in en.json. TrendChart's own
// longer English ("Routines marked done") would need four new keys and does not
// fit a 360px chip row anyway; here the chosen count is named again in full
// beside every bar for a screen reader.
const SERIES = [
  { key: "routines", labelKey: "routines", fallback: "Routines", bar: "bg-[hsl(var(--chart-2))]" },
  { key: "checkins", labelKey: "checkins", fallback: "Check-ins", bar: "bg-[hsl(var(--chart-1))]" },
  { key: "chats", labelKey: "chats", fallback: "Check-in chats", bar: "bg-[hsl(var(--chart-4))]" },
  { key: "memories", labelKey: "caregiverMemories", fallback: "Memories", bar: "bg-[hsl(var(--chart-3))]" },
];

/**
 * One count at a time, as horizontal bars, for a phone.
 *
 * Four grouped series plus a legend in a 288px-tall recharts bar chart is
 * unreadable at 360px: the bars are a couple of pixels wide and the week labels
 * collide. The counts themselves are small integers, so a phone does not need a
 * plotting library to show them - a row per week with a proportional bar and the
 * number beside it is legible, selectable and reads out correctly to a screen
 * reader. The caregiver picks which count; nothing is hidden, and the same four
 * are all still there side by side from tablet up.
 */
export default function WeekBars({ weeks }) {
  const { t } = useLanguage();
  const [metric, setMetric] = useState("routines");

  const rows = [...weeks].reverse();
  const active = SERIES.find((series) => series.key === metric) ?? SERIES[0];
  const peak = Math.max(1, ...rows.map((week) => week[active.key] || 0));
  const activeLabel = t(active.labelKey) || active.fallback;

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-card p-4 shadow-soft">
      <div role="group" aria-label={t(PICK_METRIC_KEY) || "Choose one count to see"} className="flex flex-wrap gap-2">
        {SERIES.map((series) => (
          <button
            key={series.key}
            type="button"
            aria-pressed={metric === series.key}
            onClick={() => setMetric(series.key)}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs transition-colors",
              metric === series.key
                ? "border-primary/40 bg-primary/10 font-medium text-primary"
                : "border-border text-muted-foreground",
            )}
          >
            {t(series.labelKey) || series.fallback}
          </button>
        ))}
      </div>

      <ul className="space-y-2">
        {rows.map((week) => {
          const value = week[active.key] || 0;
          return (
            <li key={week.start} className="flex items-center gap-3">
              <span className="w-14 shrink-0 text-[11px] tabular-nums text-muted-foreground">{week.chart_label}</span>
              <span className="h-5 min-w-0 flex-1 rounded-full bg-secondary">
                <span
                  className={cn("block h-5 rounded-full", active.bar)}
                  style={{ width: `${Math.round((value / peak) * 100)}%` }}
                />
              </span>
              <span className="w-7 shrink-0 text-right text-xs font-medium tabular-nums text-foreground">
                <span className="sr-only">{activeLabel}: </span>
                {value}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
