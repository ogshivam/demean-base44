import PriorityCard from "@/components/priority/PriorityCard";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

/**
 * One column of the board. It is a drop target only for people who may edit the
 * board; everyone else sees the same placement and nothing that invites a drag.
 */
export default function QuadrantColumn({
  quadrant,
  items,
  data,
  isOver = false,
  draggingId = null,
  onDragEnter,
  onDragLeave,
  onDrop,
  cardProps,
}) {
  const { t } = useLanguage();
  const droppable = data.can_edit;

  return (
    <section
      aria-label={t(quadrant.titleKey)}
      onDragOver={(event) => {
        if (!droppable) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        onDragEnter?.(quadrant.key);
      }}
      onDragLeave={(event) => {
        if (!droppable) return;
        if (!event.currentTarget.contains(event.relatedTarget)) onDragLeave?.();
      }}
      onDrop={(event) => {
        if (!droppable) return;
        event.preventDefault();
        onDrop?.(event.dataTransfer.getData("text/plain"), quadrant);
      }}
      className={cn(
        "rounded-3xl border border-border/70 bg-secondary/25 p-4 transition-colors",
        isOver && "border-primary/60 bg-primary/5",
      )}
    >
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t(quadrant.titleKey)}</h2>
        <span className="text-[11px] tabular-nums text-muted-foreground">{items.length}</span>
      </div>

      <div className="mt-3 space-y-3">
        {items.length ? (
          items.map((item) => (
            <PriorityCard
              key={item.id}
              item={item}
              dragging={draggingId === item.id}
              {...cardProps}
            />
          ))
        ) : (
          <p className="px-1 py-6 text-center text-xs text-muted-foreground">
            {droppable ? "Nothing here — drag a card in, or use Move to." : "Nothing here"}
          </p>
        )}
      </div>
    </section>
  );
}