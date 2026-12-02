import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import { getMemory } from "@/lib/fns/memories";
import { useMediaUrls } from "@/lib/useMediaUrls";

export const Route = createFileRoute("/_authed/patient/memories/$memoryId")({
  head: () => ({ meta: [{ title: "A memory — Demean" }] }),
  component: PatientMemoryPage,
});

function PatientMemoryPage() {
  const { memoryId } = Route.useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["memory", memoryId],
    queryFn: () => getMemory({ data: { memory_id: memoryId } }),
  });
  const urls = useMediaUrls((data?.assets || []).map((asset) => asset.id));

  if (isLoading || !data) {
    return (
      <div className="space-y-5 pt-2">
        <Skeleton className="h-10 w-32 rounded-lg" />
        <Skeleton className="h-80 rounded-3xl" />
        <Skeleton className="h-8 w-2/3 rounded-lg" />
      </div>
    );
  }

  const [first, ...rest] = data.assets;

  return (
    <div className="space-y-7 pt-2">
      <Link to="/patient/memories" className="inline-flex min-h-[2.75rem] items-center gap-2 text-lg font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-5 w-5" strokeWidth={1.8} />
        My memories
      </Link>

      {first ? (
        <figure className="overflow-hidden rounded-3xl border border-border bg-secondary">
          {urls[first.id] ? (
            <Image src={urls[first.id]} alt={first.caption || data.memory.title} className="max-h-[70vh] w-full object-contain" fittingType="fit" />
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
          <p className="mt-6 text-lg text-muted-foreground">With {data.memory.people.join(", ")}</p>
        ) : null}
      </div>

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