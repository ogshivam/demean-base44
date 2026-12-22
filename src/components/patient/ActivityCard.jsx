import { Link } from "@tanstack/react-router";
import * as Icons from "lucide-react";

/** One activity, offered as a single large, unhurried tile. */
export default function ActivityCard({ activity, difficulty }) {
  const Icon = Icons[activity.icon] || Icons.Sparkles;
  return (
    <Link
      to="/patient/activities/$activityKey"
      params={{ activityKey: activity.key }}
      search={{ difficulty }}
      className="flex min-h-[6rem] items-center gap-4 rounded-3xl border border-border bg-card p-5 text-left shadow-soft transition-colors hover:bg-secondary/40"
    >
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary text-primary">
        <Icon className="h-7 w-7" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <span>
        <span className="block font-display text-xl leading-snug text-foreground">{activity.label}</span>
        <span className="mt-1 block text-base leading-relaxed text-muted-foreground">{activity.description}</span>
      </span>
    </Link>
  );
}
