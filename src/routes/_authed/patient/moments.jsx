import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import MomentSlideshow from "@/components/patient/MomentSlideshow";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getMoments } from "@/lib/fns/moments";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/moments")({
  head: () => ({ meta: [{ title: "Moments — Demean" }] }),
  component: PatientMomentsPage,
});

function PatientMomentsPage() {
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["moments"],
    queryFn: () => getMoments(),
  });

  const urls = useMediaUrls((data?.items || []).map((item) => item.cover_asset_id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl leading-tight text-foreground">Moments</h1>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          A few of your own memories, one at a time.
        </p>
      </div>

      {isLoading ? (
        <>
          <Skeleton className="h-[26rem] rounded-3xl" />
          <Skeleton className="h-14 rounded-2xl" />
        </>
      ) : isError ? (
        <div className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
          <p className="text-lg text-foreground">{t("loadError")}</p>
          <Button onClick={() => refetch()} className="mt-4 min-h-[3rem] rounded-2xl text-base">
            {t("retry")}
          </Button>
        </div>
      ) : data?.items?.length ? (
        <MomentSlideshow items={data.items} urls={urls} />
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No moments yet"
          body="When your family adds memories with a photograph, a few of them will appear here."
        />
      )}
    </div>
  );
}