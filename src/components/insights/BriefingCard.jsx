import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCaregiverBriefing } from "@/lib/fns/insights";

/**
 * What is actually recorded today, plus a short written summary.
 * The observations are computed on the server; the prose may only rest on them.
 */
export default function BriefingCard() {
  const { data, isLoading } = useQuery({ queryKey: ["briefing"], queryFn: () => getCaregiverBriefing() });

  if (isLoading || !data) return <Skeleton className="h-40 rounded-3xl" />;

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} />
        <h2 className="font-display text-xl text-foreground">Today at a glance</h2>
      </div>

      {data.summary ? (
        <p className="mt-3 text-sm leading-relaxed text-foreground">{data.summary}</p>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          A written summary is not available right now. The recorded facts are below.
        </p>
      )}

      <ul className="mt-4 space-y-1.5">
        {data.observed.map((item) => (
          <li key={item.id} className="flex gap-2 text-sm text-muted-foreground">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
            <span className="min-w-0 flex-1">{item.text}</span>
          </li>
        ))}
      </ul>

      {data.followups.length ? (
        <div className="mt-5 rounded-2xl bg-secondary/60 px-4 py-3">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Worth a look</p>
          <ul className="mt-2 space-y-1.5">
            {data.followups.map((item, index) => (
              <li key={index} className="text-sm leading-relaxed text-foreground">
                {item.text}
                {item.based_on.length ? (
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">Based on: {item.based_on.join("; ")}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        Written from what is recorded here. A reminder not marked done is not evidence of anything.
      </p>
    </section>
  );
}