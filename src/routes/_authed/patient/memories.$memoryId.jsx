import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import MemoryNarrator from "@/components/patient/MemoryNarrator";
import MyRecordingTranscript from "@/components/patient/MyRecordingTranscript";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import LiveStatus from "@/components/patient/LiveStatus";
import { getMemory } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useLanguage } from "@/lib/language";
import QueryError from "@/components/common/QueryError";

export const Route = createFileRoute("/_authed/patient/memories/$memoryId")({
  head: () => ({ meta: [{ title: "A memory — Demean" }] }),
  component: PatientMemoryPage,
});

function PatientMemoryPage() {
  const { t } = useLanguage();
  const { memoryId } = Route.useParams();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["memory", memoryId],
    queryFn: () => getMemory({ data: { memory_id: memoryId } }),
  });
  const urls = useMediaUrls((data?.assets || []).map((asset) => asset.id));

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (isLoading || !data) {
    return (
      <div className="space-y-5 pt-2" aria-busy="true">
        <LiveStatus>{t("openingThisMemory")}</LiveStatus>
        <Skeleton className="h-10 w-32 rounded-lg" />
        <Skeleton className="h-80 rounded-3xl" />
        <Skeleton className="h-8 w-2/3 rounded-lg" />
      </div>
    );
  }

  const photos = data.assets.filter((asset) => asset.kind !== "audio");
  const recordings = data.assets.filter((asset) => asset.kind === "audio");
  const [first, ...rest] = photos;

  return (
    <div className="space-y-7 pt-2">
      <Link to="/patient/memories" className="inline-flex min-h-[2.75rem] items-center gap-2 text-lg font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
        {t("memories")}
      </Link>

      {first ? (
        <figure className="overflow-hidden rounded-3xl border border-border bg-secondary">
          {urls[first.id] ? (
            <Image
              src={urls[first.id]}
              alt={first.caption || data.memory.title}
              className="h-full max-h-[70vh] w-full object-contain"
              fittingType="fit"
              aspectRatio="4 / 3"
            />
          ) : (
            <div className="aspect-[4/3] w-full" />
          )}
        </figure>
      ) : null}

      <div>
        <h1 className="font-display text-4xl leading-tight text-foreground">{data.memory.title}</h1>
        <p className="mt-2 text-xl text-muted-foreground">
          {[data.memory.memory_date, data.memory.place].filter(Boolean).join(" · ")}
        </p>
        {data.memory.body ? (
          <p className="mt-6 whitespace-pre-line text-xl leading-relaxed text-foreground/90">{data.memory.body}</p>
        ) : null}
        {data.memory.people?.length ? (
          <p className="mt-6 text-lg text-muted-foreground">{t("withPeople", { names: data.memory.people.join(", ") })}</p>
        ) : null}
      </div>

      <MemoryNarrator memoryId={data.memory.id} title={data.memory.title} />

      {recordings.length ? (
        <div className="space-y-4">
          {recordings.map((asset) => (
            <div key={asset.id} className="rounded-3xl border border-border bg-card px-5 py-5">
              <p className="mb-3 text-lg font-medium text-foreground">{t("listen")}</p>
              {urls[asset.id] ? (
                <audio
                  controls
                  preload="none"
                  src={urls[asset.id]}
                  className="w-full"
                  aria-label={asset.caption || t("aVoiceNote")}
                />
              ) : (
                <div className="h-10 w-full rounded-lg bg-secondary motion-safe:animate-pulse" />
              )}
              {asset.transcript ? (
                <details className="mt-3">
                  <summary className="flex min-h-[2.75rem] cursor-pointer items-center text-lg text-muted-foreground">
                    {t("readAlong")}
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-lg leading-relaxed text-foreground/90">{asset.transcript}</p>
                </details>
              ) : null}
              {!asset.transcript && data.can_transcribe ? (
                <MyRecordingTranscript
                  assetId={asset.id}
                  onSaved={() => queryClient.invalidateQueries({ queryKey: ["memory", memoryId] })}
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {rest.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {rest.map((asset) => (
            <figure key={asset.id} className="overflow-hidden rounded-2xl border border-border bg-secondary">
              {urls[asset.id] ? <Image src={urls[asset.id]} alt={asset.caption || data.memory.title} className="w-full object-cover" /> : null}
              {asset.caption ? <figcaption className="bg-card px-4 py-2.5 text-base text-muted-foreground">{asset.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
      ) : null}
    </div>
  );
}