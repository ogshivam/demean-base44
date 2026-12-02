import { cn } from "@/lib/utils";

/** A calm, honest empty state — never a cheerful illustration. */
export default function EmptyState({ icon: Icon, title, body, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/40 px-6 py-14 text-center",
        className,
      )}
    >
      {Icon ? (
        <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <Icon className="h-5 w-5" strokeWidth={1.6} />
        </span>
      ) : null}
      <p className="font-display text-xl text-foreground">{title}</p>
      {body ? <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}