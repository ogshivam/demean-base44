import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lightbulb, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRoutineAdvice } from "@/lib/fns/insights";
import { useLanguage } from "@/lib/language";
import QueryError from "@/components/common/QueryError";

/**
 * Suggestions about the shape of the day. Every suggestion cites the recorded
 * observation behind it, nothing here changes a routine, and the answer is
 * reused until the underlying reminders or routines change.
 */
export default function RoutineAdviceCard() {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["routine-advice"],
    queryFn: () => getRoutineAdvice({ data: { language } }),
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const refresh = useMutation({
    mutationFn: () => getRoutineAdvice({ data: { force: true, language } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["routine-advice"], result);
      if (result?.limited) toast.message(t("theDailySummaryLimitHasBeen"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeRefreshed")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (isLoading || !data) return <Skeleton className="h-28 rounded-3xl" />;
  if (!data.suggestions.length) return null;

  return (
    <section className="rounded-3xl border border-accent/30 bg-accent/[0.06] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-accent" strokeWidth={1.8} />
          <h2 className="font-display text-lg text-foreground">{t("worthReviewing")}</h2>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full text-muted-foreground"
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending || data.limited}
          aria-label={t("refreshSuggestions")}
        >
          <RefreshCw className={refresh.isPending ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} strokeWidth={1.9} />
        </Button>
      </div>
      <ul className="mt-3 space-y-3">
        {data.suggestions.map((item, index) => (
          <li key={index} className="text-sm leading-relaxed text-foreground">
            {item.text}
            {item.based_on.length ? (
              <span className="mt-0.5 block text-[11px] text-muted-foreground">{t("basedOnList", { list: item.based_on.join("; ") })}</span>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        {t("suggestionsOnlyNothingChangesUntilYou")}
      </p>
    </section>
  );
}