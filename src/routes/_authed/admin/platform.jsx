import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, HeartHandshake, Images, Mail } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { getPlatformOverview } from "@/lib/fns/admin";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/admin/platform")({
  head: () => ({ meta: [{ title: "Platform — Demean" }] }),
  component: PlatformPage,
});

function PlatformPage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["platform"], queryFn: () => getPlatformOverview() });

  const tiles = [
    { label: t("tileCareSpaces"), value: data?.spaces, icon: HeartHandshake },
    { label: t("tileActiveMembers"), value: data?.members, icon: Activity },
    { label: t("tileMemoriesStored"), value: data?.memories, icon: Images },
    { label: t("tilePendingInvitations"), value: data?.invitations, icon: Mail },
  ];

  if (isError) return <QueryError retry={refetch} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("platform")}
        description={t("operationalCountsOnlyThisConsoleDelibera")}
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-2xl border border-border/70 bg-card px-4 py-4 sm:px-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] uppercase leading-snug tracking-[0.18em] text-muted-foreground">{tile.label}</p>
                <tile.icon className="h-4 w-4 shrink-0 text-primary/60" strokeWidth={1.7} />
              </div>
              <p className="mt-2 font-display text-3xl leading-none text-foreground">{tile.value ?? 0}</p>
            </div>
          ))}
        </div>
      )}

      <section className="rounded-3xl border border-border/70 bg-card p-5 sm:p-6">
        <h2 className="font-display text-xl text-foreground">{t("whatThisConsoleCanAndCannot")}</h2>
        <ul className="mt-4 max-w-prose space-y-3 text-sm leading-relaxed text-muted-foreground">
          <li>{t("accountsRolesAndProvisioningAreManaged")}</li>
          <li>There is no public path to administrator access — new administrators are invited by an existing one.</li>
          <li>
            There is no way to open a family’s memories from here. Support access to content would be a separate,
            one-time, consented and audited workflow, and does not exist yet.
          </li>
        </ul>
        {data ? <p className="mt-5 text-xs text-muted-foreground">Counts taken {formatDateTime(data.generated_at)}.</p> : null}
      </section>
    </div>
  );
}