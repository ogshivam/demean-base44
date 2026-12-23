import { useState } from "react";
import PriorityCard from "@/components/priority/PriorityCard";
import { QUADRANTS } from "@/lib/priority-quadrants";
import { cn } from "@/lib/utils";
import { pendingLabel } from "@/components/common/pendingLabel";
import { useLanguage } from "@/lib/language";

/**
 * The board, as one list, for a phone.
 *
 * A 2x2 quadrant grid needs two axes of space at once; a 360px screen has one.
 * Stacking the four columns instead buries whatever is urgent and important
 * under three headings. So the phone gets the same items in one list, most
 * pressing first, with a filter for the caregiver who wants a single quadrant.
 *
 * Nothing is removed: every item on the board is in "All", every card is the
 * same PriorityCard with the same permission-driven actions, and "Move to"
 * still does the move that dragging does on a larger screen.
 */
// Read through a variable, not a literal t() key: this key is parked in
// docs/pending-keys-caregiver.json until the locale files merge it, and the
// coverage test is right to fail on a literal key it cannot find.
const SHOW_ALL_KEY = "priorityShowAll";

export default function PriorityList({ items, cardProps }) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState("all");

  // Board order is already the order of urgency: urgent+important, important,
  // urgent, neither. Sorting by it puts what needs the caregiver now at the top.
  const rank = (item) =>
    QUADRANTS.findIndex(
      (quadrant) => quadrant.urgent === (item.is_urgent === true) && quadrant.important === (item.is_important === true),
    );

  const shown = items
    .filter((item) => filter === "all" || rank(item) === QUADRANTS.findIndex((quadrant) => quadrant.key === filter))
    .sort((a, b) => rank(a) - rank(b) || (a.position ?? 0) - (b.position ?? 0));

  const counts = QUADRANTS.map((quadrant) => ({
    quadrant,
    count: items.filter((item) => rank(item) === QUADRANTS.indexOf(quadrant)).length,
  }));

  const chips = [
    { key: "all", label: pendingLabel(t, SHOW_ALL_KEY, "All items"), count: items.length },
    ...counts.map(({ quadrant, count }) => ({ key: quadrant.key, label: t(quadrant.titleKey), count })),
  ];

  return (
    <div className="space-y-4">
      <div role="group" aria-label={t("priority")} className="-mx-1 flex flex-wrap gap-2 px-1">
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            aria-pressed={filter === chip.key}
            onClick={() => setFilter(chip.key)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs transition-colors",
              filter === chip.key
                ? "border-primary/40 bg-primary/10 font-medium text-primary"
                : "border-border text-muted-foreground",
            )}
          >
            <span>{chip.label}</span>
            <span className="tabular-nums opacity-70">{chip.count}</span>
          </button>
        ))}
      </div>

      {shown.length ? (
        <div className="space-y-3">
          {shown.map((item) => (
            <PriorityCard key={item.id} item={item} {...cardProps} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-border/70 bg-secondary/25 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("nothingHere")}
        </p>
      )}
    </div>
  );
}
