import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import RecordTable from "@/components/admin/RecordTable";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { listPlatformEvents } from "@/lib/fns/admin";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/admin/activity")({
  head: () => ({ meta: [{ title: "Platform activity — Demean" }] }),
  component: PlatformActivityPage,
});

function PlatformActivityPage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["platform-events"], queryFn: () => listPlatformEvents() });

  if (isError) return <QueryError error={error} retry={refetch} />;

  return (
    <div className="space-y-7">
      <PageHeader
        title={t("platformActivity")}
        description={t("administrativeAndSecurityRelevantActions")}
      />

      {isLoading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : data?.length ? (
        <RecordTable
          rows={data}
          rowKey={(entry) => entry.id}
          columns={[
            {
              header: t("whatHappened"),
              cell: (entry) => (
                <>
                  <p className="text-foreground">{entry.summary}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{entry.action}</p>
                </>
              ),
            },
            {
              header: t("columnBy"),
              cell: (entry) => (
                <span className="break-all text-xs text-muted-foreground">{entry.actor_email || t("unknownActor")}</span>
              ),
            },
            {
              header: t("columnWhen"),
              align: "right",
              cell: (entry) => (
                <span className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(entry.created_date)}</span>
              ),
            },
          ]}
        />
      ) : (
        <EmptyState
          icon={History}
          title={t("nothingRecordedYet")}
          body={t("invitingAnAdministratorOrChangingAn")}
        />
      )}
    </div>
  );
}