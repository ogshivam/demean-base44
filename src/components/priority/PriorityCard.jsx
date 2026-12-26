import { Bell, BellPlus, Check, MoveRight, Pencil, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateShort } from "@/lib/datetime";
import { QUADRANTS, quadrantFor } from "@/lib/priority-quadrants";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const QUADRANT_STYLE = {
  "urgent-important": "bg-destructive/10 text-destructive",
  important: "bg-accent/15 text-accent-foreground",
  urgent: "bg-warm/25 text-warm-foreground",
  neither: "bg-secondary text-muted-foreground",
};

// Locale keys, not English. These badges sit on every card on the board and
// were the last untranslated text on it, alongside the column headings.
const QUADRANT_LABEL_KEY = {
  "urgent-important": "urgentImportant",
  important: "important",
  urgent: "urgentShort",
  neither: "neitherShort",
};

/**
 * One card on the board. A card can be dragged between columns, and the same
 * move is always available from "Move to" for keyboard and touch. Moving only
 * changes the card's place on the board — never its date, owner, note or state.
 */
export default function PriorityCard({
  item,
  data,
  onEdit,
  onDelete,
  onToggle,
  onCreateReminder,
  onMove,
  onDragStart,
  onDragEnd,
  dragging = false,
}) {
  const { t } = useLanguage();
  const done = item.status === "done";
  const quadrant = quadrantFor(item);
  const canMove = data.can_edit && !!onMove && !done;

  return (
    <div
      draggable={canMove}
      onDragStart={(event) => {
        if (!canMove) return;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", item.id);
        onDragStart?.(item.id);
      }}
      onDragEnd={() => onDragEnd?.()}
      className={cn(
        "rounded-2xl border border-border/70 bg-card px-4 py-4 transition-shadow hover:shadow-soft",
        done && "opacity-70",
        canMove && "cursor-grab active:cursor-grabbing",
        dragging && "opacity-50",
      )}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => data.can_edit && onToggle(item)}
          disabled={!data.can_edit}
          aria-label={done ? t("markAsOpenAgain") : t("markDone")}
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors",
            done ? "text-primary" : "text-muted-foreground hover:text-primary",
          )}
        >
          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full border", done ? "border-primary bg-primary text-primary-foreground" : "border-current")}>
            {done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-medium leading-snug text-foreground", done && "line-through")}>{item.title}</p>
          {item.detail ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p> : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", QUADRANT_STYLE[quadrant.key])}>
              {t(QUADRANT_LABEL_KEY[quadrant.key])}
            </span>
            {item.due_date ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                {formatDateShort(item.due_date)}
              </span>
            ) : null}
            {item.owner_name ? (
              <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                <User className="h-2.5 w-2.5" strokeWidth={2} />
                {item.owner_name}
              </span>
            ) : null}
            {item.related_reminder_id ? (
              <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                <Bell className="h-2.5 w-2.5" strokeWidth={2} />
                {t("reminderLinked")}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex max-w-[6rem] shrink-0 flex-wrap items-center justify-end gap-0.5 sm:max-w-none">
          {canMove ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 rounded-full"
                  aria-label={t("moveCardElsewhere", { title: item.title })}
                >
                  <MoveRight className="h-3.5 w-3.5" strokeWidth={1.8} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">{t("moveTo")}</DropdownMenuLabel>
                {QUADRANTS.map((target) => (
                  <DropdownMenuItem
                    key={target.key}
                    disabled={target.key === quadrant.key}
                    onSelect={() => onMove(item, target)}
                  >
                    {/* titleKey, not title: QUADRANTS dropped `title` when the
                        headings were translated, so every "Move to" entry here
                        was rendering blank. */}
                    {t(target.titleKey)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {data.can_create_reminder && onCreateReminder && !item.related_reminder_id ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 rounded-full"
              onClick={() => onCreateReminder(item)}
              aria-label={t("createReminderFrom", { title: item.title })}
            >
              <BellPlus className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Button>
          ) : null}
          {data.can_edit ? (
            <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full" onClick={() => onEdit(item)} aria-label={t("editItem")}>
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Button>
          ) : null}
          {data.can_delete ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 rounded-full text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(item)}
              aria-label={t("archiveItem")}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}