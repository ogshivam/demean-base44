import { formatDateShort } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const MOOD = {
  good: { label: "Good", style: "bg-success/15 text-success" },
  okay: { label: "Okay", style: "bg-warm/25 text-warm-foreground" },
  hard: { label: "A hard day", style: "bg-destructive/10 text-destructive" },
};

/** Only check-ins the patient chose to share ever reach this list. */
export default function CheckInList({ items = [] }) {
  const { t } = useLanguage();
  if (!items.length) {
    return (
      <p className="rounded-3xl border border-border/70 bg-card px-6 py-8 text-sm text-muted-foreground">
        {t("noCheckInsHaveBeenShared")}
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((entry) => {
        const mood = MOOD[entry.mood] || MOOD.okay;
        return (
          <li key={entry.id} className="rounded-3xl border border-border/70 bg-card px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">{formatDateShort(entry.on_date)}</p>
              <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", mood.style)}>{mood.label}</span>
            </div>
            {entry.note ? (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{entry.note}</p>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{t("noNoteWithThisCheckIn")}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}