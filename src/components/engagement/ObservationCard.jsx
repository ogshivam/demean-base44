import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dismissObservation, saveObservationContext } from "@/lib/fns/engagement";
import { useLanguage } from "@/lib/language";

/** One factual observation, with exactly what it was counted from. */
export default function ObservationCard({ observation }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [note, setNote] = useState(observation.context_note || "");
  const [open, setOpen] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["engagement"] });

  const dismiss = useMutation({
    mutationFn: () => dismissObservation({ data: { key: observation.key, dismissed: !observation.dismissed } }),
    onSuccess: () => {
      refresh();
      toast.success(observation.dismissed ? t("observationRestored") : t("observationDismissed"));
    },
    onError: (error) => toast.error(error?.message || t("thatCouldNotBeDismissed")),
  });

  const saveNote = useMutation({
    mutationFn: () => saveObservationContext({ data: { key: observation.key, note } }),
    onSuccess: () => {
      refresh();
      toast.success(t("yourContextIsSaved"));
    },
    onError: (error) => toast.error(error?.message || t("thatNoteCouldNotBeSaved")),
  });

  return (
    <article className="rounded-3xl border border-border bg-card px-5 py-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg leading-relaxed text-foreground">{observation.text}</p>
        <Button
          variant="ghost"
          size={observation.dismissed ? "sm" : "icon"}
          className="h-9 shrink-0 rounded-full text-muted-foreground"
          onClick={() => dismiss.mutate()}
          disabled={dismiss.isPending}
          aria-label={observation.dismissed ? t("restoreThisObservation") : t("dismissThisObservation")}
        >
          {dismiss.isPending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : observation.dismissed ? "Restore" : <X className="h-4 w-4" />}
        </Button>
      </div>

      <button
        type="button"
        className="mt-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:underline"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {t("whatThisIsBasedOn")}
      </button>
      {open ? <p className="mt-2 rounded-2xl bg-secondary/50 px-4 py-3 text-sm leading-relaxed text-muted-foreground">{observation.detail}</p> : null}

      {observation.context_note ? (
        <p className="mt-3 rounded-2xl bg-support/[0.08] px-4 py-3 text-base leading-relaxed text-foreground">
          {observation.context_note}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("addYourOwnContext")}
          aria-label={`Context for ${observation.key}`}
          className="min-h-[2.75rem] flex-1 text-base"
          maxLength={500}
        />
        <Button size="sm" className="rounded-full" onClick={() => saveNote.mutate()} disabled={saveNote.isPending || !note.trim()}>
          {t("save")}
        </Button>
      </div>
    </article>
  );
}
