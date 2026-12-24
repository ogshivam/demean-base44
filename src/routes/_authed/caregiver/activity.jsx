import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { History, ShieldCheck } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { listAudit } from "@/lib/fns/access";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/activity")({
  head: () => ({ meta: [{ title: "Activity — Demean" }] }),
  component: ActivityPage,
});

const GROUP_LABELS = {
  memory: "Memories",
  reminder: "Reminders",
  member: "People",
  invitation: "Invitations",
  permissions: "Permissions",
  priority: "Priority board",
  story: "Family stories",
  consent: "Consent",
  care_space: "Care space",
  patient_profile: "Patient details",
};

function ActivityPage() {
  const { t } = useLanguage();
  const [filter, setFilter] = useState("all");
  const { data, isLoading, error } = useQuery({ queryKey: ["audit"], queryFn: () => listAudit({ data: {} }) });

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("activity")} />
        <EmptyState
          icon={ShieldCheck}
          title={t("youCannotSeeThisHistory")}
          body={t("viewingActivityNeedsToBeGranted")}
        />
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56 rounded-xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const groups = ["all", ...new Set(data.entries.map((entry) => entry.resource_type).filter(Boolean))];
  const entries = filter === "all" ? data.entries : data.entries.filter((entry) => entry.resource_type === filter);

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("activity")}
        description={
          data.can_view_audit
            ? "Every access and change in this care space, with who did it and when. Records are written by the server, never by the browser."
            : "A short recent feed of what has changed. Full audit history has not been granted to you."
        }
      />

      {data.can_view_audit ? (
        <div className="flex flex-wrap gap-2">
          {groups.map((group) => (
            <button
              key={group}
              type="button"
              onClick={() => setFilter(group)}
              className={cn(
                // min-h-11: these were 28px-tall filters on the screen a
                // caregiver scrolls with a thumb.
                "inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs capitalize transition-colors",
                filter === group
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {group === "all" ? "Everything" : GROUP_LABELS[group] || group}
            </button>
          ))}
        </div>
      ) : null}

      {entries.length ? (
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
          <ul className="divide-y divide-border/70">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
                <span className="w-36 shrink-0 text-xs tabular-nums text-muted-foreground">{formatDateTime(entry.created_date)}</span>
                <span className="min-w-0 flex-1 text-sm text-foreground">{entry.summary || entry.action}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {entry.actor_email || "system"}
                  {entry.actor_role ? ` · ${entry.actor_role}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <EmptyState icon={History} title={t("nothingRecordedYet")} body={t("changesToMemoriesRemindersAndAccess")} />
      )}
    </div>
  );
}