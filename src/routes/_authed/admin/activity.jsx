import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { listPlatformEvents } from "@/lib/fns/admin";
import QueryError from "@/components/common/QueryError";

export const Route = createFileRoute("/_authed/admin/activity")({
  head: () => ({ meta: [{ title: "Platform activity — Demean" }] }),
  component: PlatformActivityPage,
});

function PlatformActivityPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["platform-events"], queryFn: () => listPlatformEvents() });

  if (isError) return <QueryError retry={refetch} />;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Platform activity"
        description="Administrative and security-relevant actions, recorded automatically from the session that performed them. Care-space activity never appears here."
      />

      {isLoading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : data?.length ? (
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/60 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-medium">What happened</th>
                <th className="hidden px-5 py-3 font-medium sm:table-cell">By</th>
                <th className="px-5 py-3 text-right font-medium">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {data.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-5 py-3.5">
                    <p className="text-foreground">{entry.summary}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{entry.action}</p>
                  </td>
                  <td className="hidden px-5 py-3.5 text-xs text-muted-foreground sm:table-cell">
                    {entry.actor_email || "Unknown"}
                  </td>
                  <td className="px-5 py-3.5 text-right text-xs text-muted-foreground">
                    {formatDateTime(entry.created_date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={History}
          title="Nothing recorded yet"
          body="Inviting an administrator or changing an account will appear here, with who did it and when."
        />
      )}
    </div>
  );
}