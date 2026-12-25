import { useState } from "react";
import { ChevronDown, Heart, Images, Mic, Sunrise } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const KIND = {
  routines: { icon: Sunrise, count: "trendCountRoutines" },
  checkins: { icon: Heart, count: "trendCountCheckins" },
  chats: { icon: Mic, count: "trendCountChats" },
  memories: { icon: Images, count: "trendCountMemories" },
};

/**
 * One week, with the counts and the records behind them. A caregiver can check
 * a number against what actually happened instead of taking the chart's word.
 */
export default function WeekRow({ week, isCurrent }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const counts = [
    { key: "routines", value: week.routines },
    { key: "checkins", value: week.checkins },
    { key: "chats", value: week.chats },
    { key: "memories", value: week.memories },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-secondary/40"
      >
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">
            {isCurrent ? t("thisWeek") : week.label}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {counts.map((count) => t(KIND[count.key].count, { count: count.value })).join(" · ")}
          </p>
        </div>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </button>

      {open ? (
        week.records.length ? (
          <ul className="space-y-1 border-t border-border/70 px-4 py-3">
            {week.records.map((record, index) => {
              const kind = KIND[record.kind];
              return (
                <li key={`${record.date}-${record.kind}-${index}`} className="flex items-start gap-3 py-1.5">
                  <kind.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-sm text-foreground/90">{record.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{record.date}</span>
                </li>
              );
            })}
            {week.records.length >= 24 ? (
              <li className="pt-2 text-xs text-muted-foreground">{t("showingTheMostRecentRecordsFor")}</li>
            ) : null}
          </ul>
        ) : (
          <p className="border-t border-border/70 px-4 py-3 text-sm text-muted-foreground">
            {t("nothingWasRecordedInThisWeek")}
          </p>
        )
      ) : null}
    </div>
  );
}