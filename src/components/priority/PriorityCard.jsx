import { BellPlus, Check, Pencil, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateShort } from "@/lib/datetime";
import { cn } from "@/lib/utils";

const LEVEL_STYLE = {
  urgent: "bg-destructive/10 text-destructive",
  high: "bg-accent/15 text-accent-foreground",
  normal: "bg-secondary text-muted-foreground",
  low: "bg-secondary text-muted-foreground",
};

const LEVEL_LABEL = {
  urgent: "Today, if possible",
  high: "Needs attention",
  normal: "Normal",
  low: "Whenever",
};

/** One card on the board. Level is the caregiver's own wording, never a score. */
export default function PriorityCard({ item, data, onEdit, onDelete, onToggle, onCreateReminder }) {
  const done = item.status === "done";
  return (
    <div
      className={cn(
        "rounded-2xl border border-border/70 bg-card px-4 py-4 transition-shadow hover:shadow-soft",
        done && "opacity-70",
      )}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => data.can_edit && onToggle(item)}
          disabled={!data.can_edit}
          aria-label={done ? "Mark as open again" : "Mark done"}
          className={cn(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
            done ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
          )}
        >
          {done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
        </button>

        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-medium leading-snug text-foreground", done && "line-through")}>{item.title}</p>
          {item.detail ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p> : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", LEVEL_STYLE[item.level])}>
              {LEVEL_LABEL[item.level]}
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
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {data.can_create_reminder && onCreateReminder && !item.related_reminder_id ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              onClick={() => onCreateReminder(item)}
              aria-label={`Create a reminder from ${item.title}`}
            >
              <BellPlus className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Button>
          ) : null}
          {data.can_edit ? (
            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" onClick={() => onEdit(item)} aria-label="Edit item">
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Button>
          ) : null}
          {data.can_delete ? (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(item)}
              aria-label="Archive item"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
