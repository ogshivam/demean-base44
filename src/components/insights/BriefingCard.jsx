import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCaregiverBriefing } from "@/lib/fns/insights";
import QueryError from "@/components/common/QueryError";

/**
 * What is actually recorded today, plus a short written summary.
 * The observations are computed on the server; the prose may only rest on them.
 * The summary is cached until the underlying facts change, so simply opening
 * the dashboard does not call the model.
 */
export default function BriefingCard() {
  const queryClient = useQueryClient();
  const { language } = useLanguage();

  const { data, isLoading, isError, refetch } = useQuery({
    // The language is part of the key: the answer is written in it, and the
    // query is cached for the whole session.
    queryKey: ["briefing", language],
    queryFn: () => getCaregiverBriefing({ data: { language } }),
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const refresh = useMutation({
    mutationFn: () => getCaregiverBriefing({ data: { force: true, language } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["briefing", language], result);
      if (result?.limited) toast.message("The daily summary limit has been reached for now.");
    },
    onError: (error) => toast.error(error?.message || "That could not be refreshed."),
  });

  if (isError) return <QueryError retry={refetch} />;

  if (isLoading || !data) return <Skeleton className="h-40 rounded-3xl" />;

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" strokeWidth={1.8} />
          <h2 className="font-display text-xl text-foreground">Today at a glance</h2>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full text-muted-foreground"
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending || data.limited}
          aria-label="Write a fresh summary"
        >
          <RefreshCw className={refresh.isPending ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} strokeWidth={1.9} />
        </Button>
      </div>

      {data.limited ? (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The written summary has reached today’s limit. Everything below is still the recorded position.
        </p>
      ) : data.summary ? (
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
        Written from what is recorded here, and reused while those records stay the same. A reminder not marked done is
        not evidence of anything.
      </p>
    </section>
  );
}