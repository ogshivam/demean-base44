import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  applySuggestion,
  dismissSuggestion,
  listSuggestions,
  suggestForMemory,
} from "@/lib/fns/suggestions";
import { useLanguage } from "@/lib/language";
import QueryError from "@/components/common/QueryError";

/**
 * A suggestion is shown as a proposal and nothing else. The memory and the
 * reminder list change only when the caregiver accepts it.
 */
export default function SuggestionPanel({ memoryId, canEdit }) {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();

  const { data, isError, refetch } = useQuery({
    queryKey: ["suggestions", memoryId],
    queryFn: () => listSuggestions({ data: { memory_id: memoryId } }),
    enabled: !!canEdit,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["suggestions", memoryId] });
    queryClient.invalidateQueries({ queryKey: ["memory", memoryId] });
    queryClient.invalidateQueries({ queryKey: ["reminders"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const ask = useMutation({
    mutationFn: () => suggestForMemory({ data: { memory_id: memoryId, language } }),
    onSuccess: refresh,
    onError: (error) => toast.error(error?.message || "No ideas could be put together just now."),
  });

  const apply = useMutation({
    mutationFn: (id) => applySuggestion({ data: { suggestion_id: id } }),
    onSuccess: (result) => {
      refresh();
      toast.success(`Added ${result.applied}`);
    },
    onError: (error) => toast.error(error?.message || "That could not be added."),
  });

  const dismiss = useMutation({
    mutationFn: (id) => dismissSuggestion({ data: { suggestion_id: id } }),
    onSuccess: refresh,
    onError: (error) => toast.error(error?.message || "That could not be set aside."),
  });

  if (!canEdit) return null;

  const items = data?.items || [];

  if (isError) return <QueryError retry={refetch} />;

  return (
    <section className="space-y-3 border-t border-border/70 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("ideasFromDemean")}</h2>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full"
          onClick={() => ask.mutate()}
          disabled={ask.isPending}
        >
          <Sparkles className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.8} />
          {ask.isPending ? "Thinking…" : items.length ? "Suggest again" : "Suggest details"}
        </Button>
      </div>

      {items.length ? (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-2xl border border-accent/40 bg-accent/[0.06] p-4">
              <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                Suggestion — nothing is saved yet
              </p>

              {item.tags.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-card px-2.5 py-1 text-xs text-foreground ring-1 ring-inset ring-border"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {item.people.length ? (
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  {t("peopleNamedInIt")} <span className="font-medium">{item.people.join(", ")}</span>
                </p>
              ) : null}

              {item.place ? (
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  Place: <span className="font-medium">{item.place}</span>
                </p>
              ) : null}

              {item.date ? (
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  Date: <span className="font-medium tabular-nums">{item.date}</span>
                </p>
              ) : null}

              {item.reminder ? (
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  {t("possibleRoutine")} <span className="font-medium tabular-nums">{item.reminder.time_of_day}</span> —{" "}
                  {item.reminder.title}
                </p>
              ) : null}

              {item.sources.length ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Based on: {item.sources.map((source) => source.title).join(", ")}
                </p>
              ) : null}

              <div className="mt-3 flex gap-2">
                <Button size="sm" className="rounded-full" onClick={() => apply.mutate(item.id)} disabled={apply.isPending}>
                  <Check className="mr-1.5 h-3.5 w-3.5" strokeWidth={2.2} />
                  {t("addThese")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-muted-foreground"
                  onClick={() => dismiss.mutate(item.id)}
                  disabled={dismiss.isPending}
                >
                  <X className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} />
                  {t("noThanks")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Demean can read this memory and suggest tags, the people and place it names, a date it states, or a routine
          worth remembering. Nothing is saved until you accept it.
        </p>
      )}
    </section>
  );
}