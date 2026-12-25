import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import ErasureReviewCard from "@/components/admin/ErasureReviewCard";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { isTerminal } from "@/lib/erasure";
import { listErasureQueue } from "@/lib/fns/erasure";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/admin/erasure")({
  head: () => ({ meta: [{ title: "Erasure requests — Demean" }] }),
  component: ErasureQueuePage,
});

/**
 * The human side of erasure. Every request waits here until a person decides,
 * and carrying one out is a second, separately confirmed step.
 */
function ErasureQueuePage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["erasure-queue"], queryFn: () => listErasureQueue() });

  const items = data?.items || [];
  const open = items.filter((item) => !isTerminal(item.status));
  const closed = items.filter((item) => isTerminal(item.status));

  if (isError) return <QueryError error={error} retry={refetch} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("erasureRequests")}
        description={t("requestsToErasePersonalInformationOr")}
      />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-32 rounded-3xl" />
        </div>
      ) : null}

      {!isLoading && items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={t("noErasureRequests")}
          body={t("whenSomeoneAsksForTheirInformation")}
        />
      ) : null}

      {open.length ? (
        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("waitingOnYou")}</h2>
          {open.map((item) => (
            <ErasureReviewCard key={item.id} item={item} />
          ))}
        </section>
      ) : null}

      {closed.length ? (
        <section className="space-y-3">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("closedLabel")}</h2>
          {closed.map((item) => (
            <ErasureReviewCard key={item.id} item={item} />
          ))}
        </section>
      ) : null}
    </div>
  );
}