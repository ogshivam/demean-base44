import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Cloud, CloudRain, Sun } from "lucide-react";
import { toast } from "sonner";
import LiveStatus from "@/components/patient/LiveStatus";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getCheckIn, saveCheckIn } from "@/lib/fns/checkins";
import { cn } from "@/lib/utils";

const MOODS = [
  { value: "good", label: "Good", icon: Sun },
  { value: "okay", label: "Okay", icon: Cloud },
  { value: "hard", label: "A hard day", icon: CloudRain },
];

/**
 * A daily check-in the patient chooses to share. Nothing is scored, summarised
 * or inferred — it is simply a few words their family can read.
 */
export default function CheckInCard() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["checkin"], queryFn: () => getCheckIn() });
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
      setStatus(shared ? "Saved. Your family can see this." : "Saved. Only you can see this.");
      toast.success("Saved");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  if (!data?.can_check_in) return null;

  return (
    <section aria-labelledby="checkin-heading" className="rounded-3xl border border-border bg-card p-6">
      <h2 id="checkin-heading" className="font-display text-2xl leading-snug text-foreground">
        How are you today?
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
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <label htmlFor="checkin-note" className="text-lg font-medium text-foreground">
          Anything you would like to say?
        </label>
        <Textarea
          id="checkin-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={600}
          placeholder="A short note, if you feel like it"
          className="mt-2 text-lg"
        />
      </div>

      <label className="mt-4 flex items-start gap-3 rounded-2xl bg-secondary/50 px-4 py-3">
        <input
          type="checkbox"
          checked={shared}
          onChange={(event) => setShared(event.target.checked)}
          className="mt-1 h-5 w-5 rounded border-border"
        />
        <span className="text-base leading-relaxed text-foreground">
          Share this with my family
          <span className="mt-0.5 block text-sm text-muted-foreground">
            If you leave this unticked, nobody else can see it.
          </span>
        </span>
      </label>

      <Button
        className="mt-4 min-h-[3.5rem] w-full rounded-2xl text-lg"
        disabled={!mood || save.isPending}
        onClick={() => save.mutate()}
      >
        <Check className="mr-2 h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
        {save.isPending ? "Saving…" : "Save"}
      </Button>

      {status ? (
        <p className="mt-3 text-base text-muted-foreground">{status}</p>
      ) : data?.entry ? (
        <p className="mt-3 text-base text-muted-foreground">You already checked in today.</p>
      ) : null}

      <LiveStatus>{status}</LiveStatus>
    </section>
  );
}