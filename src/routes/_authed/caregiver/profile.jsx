import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import HomeAddressCard from "@/components/contacts/HomeAddressCard";
import CareProfileForm from "@/components/profile/CareProfileForm";
import OtherAddresses from "@/components/profile/OtherAddresses";
import { Skeleton } from "@/components/ui/skeleton";
import { getCareProfile } from "@/lib/fns/care-profile";
import { formatDateTime } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/profile")({
  head: () => ({ meta: [{ title: "Care profile — Demean" }] }),
  component: CaregiverProfilePage,
});

function CaregiverProfilePage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["care-profile"],
    queryFn: () => getCareProfile(),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["care-profile"] });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("careProfile")}
        description={t("whoThisPersonIsWhatSteadies")}
      />

      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-56 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-border bg-card px-5 py-6">
          <p className="text-sm text-foreground">{t("thisCouldNotBeLoadedRight")}</p>
          <button type="button" className="mt-3 text-sm font-medium text-primary underline" onClick={() => refetch()}>
            {t("retry")}
          </button>
        </div>
      ) : !data?.allowed ? (
        <EmptyState
          icon={UserRound}
          title={t("thisProfileIsKeptByThe")}
          body={t("youDoNotHavePermissionTo")}
        />
      ) : (
        <>
          <p className="rounded-2xl border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
            {data.profile?.reviewed_at
              ? `Last checked ${formatDateTime(data.profile.reviewed_at)}${data.profile.reviewed_by_name ? ` by ${data.profile.reviewed_by_name}` : ""}.`
              : "This profile has not been checked yet. Nothing here reaches the patient until you save it."}
          </p>

          {data.needs_review ? (
            <p className="rounded-2xl border border-warm/40 bg-warm/10 px-4 py-3 text-sm text-warm-foreground">
              It has been over six months since this was last checked. Interests, triggers and the daily
              routine can drift — worth a look before relying on it.
            </p>
          ) : null}

          <CareProfileForm profile={data.profile} canEdit={!!data.can_edit} onSaved={refresh} />

          <div className="space-y-4">
            <HomeAddressCard
              address={data.home_address || ""}
              reviewedAt={data.home_address_reviewed_at || ""}
              reviewedByName={data.home_address_reviewed_by_name || ""}
              canEdit={!!data.can_edit}
              onSaved={refresh}
            />
            <OtherAddresses
              addresses={data.addresses || []}
              canEdit={!!data.can_edit}
              canRemove={!!data.can_edit}
              onChanged={refresh}
            />
          </div>
        </>
      )}
    </div>
  );
}