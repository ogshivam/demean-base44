import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Cloud, CloudRain, Sun } from "lucide-react";
import { toast } from "sonner";
import LiveStatus from "@/components/patient/LiveStatus";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getCheckIn, saveCheckIn } from "@/lib/fns/checkins";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";
import QueryError from "@/components/common/QueryError";

const MOODS = [
  { value: "good", label: "good", icon: Sun },
  { value: "okay", label: "okay", icon: Cloud },
  { value: "hard", label: "hard", icon: CloudRain },
];

/**
 * A daily check-in the patient chooses to share. Nothing is scored, summarised
 * or inferred — it is simply a few words their family can read.
 */
export default function CheckInCard({ initial }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  // Today hands this card today's check-in with the rest of the day, so the
  // card does not open a request of its own just to learn it has nothing to show.
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["checkin"],
    queryFn: () => getCheckIn(),
    initialData: initial,
  });
  const [mood, setMood] = useState("");
  const [note, setNote] = useState("");
  const [shared, setShared] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!data?.entry) return;
    setMood(data.entry.mood || "");
    setNote(data.entry.note || "");
    setShared(data.entry.shared !== false);
  }, [data?.entry]);

  const save = useMutation({
    mutationFn: () => saveCheckIn({ data: { mood, note, shared } }),
    onSuccess: (_result, _variables) => {
      queryClient.invalidateQueries({ queryKey: ["checkin"] });
      queryClient.invalidateQueries({ queryKey: ["checkins"] });
      setStatus(t(shared ? "savedFamily" : "savedPrivate"));
      toast.success(t("save"));
    },
    // Never the server's own words here: they are English, and this is a
    // screen a Hindi or Marathi speaker reads about their own life.
    onError: () => toast.error(t("saveError")),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (!data?.can_check_in) return null;

  return (
    <section aria-labelledby="checkin-heading" className="rounded-3xl border border-border bg-card p-6">
      <h2 id="checkin-heading" className="font-display text-2xl leading-snug text-foreground">
        {t("howToday")}
      </h2>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {MOODS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setMood(option.value)}
            aria-pressed={mood === option.value}
            className={cn(
              "flex min-h-[4.5rem] flex-col items-center justify-center gap-2 rounded-2xl border px-4 text-lg font-medium transition-colors",
              mood === option.value
                ? "border-primary/50 bg-primary/[0.06] text-foreground"
                : "border-border text-muted-foreground hover:border-primary/30",
            )}
          >
            <option.icon className="h-7 w-7" strokeWidth={1.6} aria-hidden="true" />
            {t(option.value)}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <label htmlFor="checkin-note" className="text-lg font-medium text-foreground">
          {t("sayAnything")}
        </label>
        <Textarea
          id="checkin-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={600}
          placeholder={t("notePlaceholder")}
          className="mt-2 text-lg"
        />
      </div>

      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-secondary/50 px-4 py-3">
        <input
          type="checkbox"
          checked={shared}
          onChange={(event) => setShared(event.target.checked)}
          className="mt-1 h-6 w-6 rounded border-border"
        />
        <span className="text-base leading-relaxed text-foreground">
          {t("shareFamily")}
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {t("privateHelp")}
          </span>
        </span>
      </label>

      <Button
        className="mt-4 min-h-[3.5rem] w-full rounded-2xl text-lg"
        disabled={!mood || save.isPending}
        onClick={() => save.mutate()}
      >
        <Check className="mr-2 h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
        {save.isPending ? t("saving") : t("save")}
      </Button>

      {status ? (
        <p className="mt-3 text-base text-muted-foreground">{status}</p>
      ) : data?.entry ? (
        <p className="mt-3 text-base text-muted-foreground">{t("alreadyChecked")}</p>
      ) : null}

      <LiveStatus>{status}</LiveStatus>
    </section>
  );
}