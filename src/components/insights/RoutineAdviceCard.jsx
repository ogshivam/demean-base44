import { useQuery } from "@tanstack/react-query";
import { Lightbulb } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRoutineAdvice } from "@/lib/fns/insights";

/**
 * Suggestions about the shape of the day. Every suggestion cites the recorded
 * observation behind it, and nothing here changes a routine.
 */
export default function RoutineAdviceCard() {
  const { data, isLoading } = useQuery({ queryKey: ["routine-advice"], queryFn: () => getRoutineAdvice() });

  if (isLoading || !data) return <Skeleton className="h-28 rounded-3xl" />;
  if (!data.suggestions.length) return null;

  return (
    <section className="rounded-3xl border border-accent/30 bg-accent/[0.06] p-5">
      <div className="flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-accent" strokeWidth={1.8} />
        <h2 className="font-display text-lg text-foreground">Worth reviewing</h2>
      </div>
      <ul className="mt-3 space-y-3">
        {data.suggestions.map((item, index) => (
          <li key={index} className="text-sm leading-relaxed text-foreground">
            {item.text}
            {item.based_on.length ? (
              <span className="mt-0.5 block text-[11px] text-muted-foreground">Based on: {item.based_on.join("; ")}</span>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Suggestions only. Nothing changes until you change it, and medication is never altered here.
      </p>
    </section>
  );
}