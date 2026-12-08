import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, HandHeart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  addVoiceCheckInNote,
  approveVoiceCheckInSummary,
  convertVoiceCheckInToMemory,
  summarizeVoiceCheckIn,
} from "@/lib/fns/voice-checkins";
import { useLanguage } from "@/lib/language";

/** One recorded check-in, read by a caregiver: the words, a draft, and a choice. */
export default function VoiceCheckInRow({ entry, canReview }) {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(entry.followup_requested === true);
  const [note, setNote] = useState(entry.caregiver_note || "");

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["voice-checkins"] });

  const summarize = useMutation({
    mutationFn: () => summarizeVoiceCheckIn({ data: { check_in_id: entry.id, language } }),
    onSuccess: () => {
      refresh();
      toast.success("A draft summary is ready for you to read");
    },
    onError: (error) => toast.error(error?.message || "A draft could not be written."),
  });

  const approve = useMutation({
    mutationFn: () => approveVoiceCheckInSummary({ data: { check_in_id: entry.id } }),
    onSuccess: () => {
      refresh();
      toast.success("Approved");
    },
    onError: (error) => toast.error(error?.message || "That could not be approved."),
  });

  const keep = useMutation({
    mutationFn: () => convertVoiceCheckInToMemory({ data: { check_in_id: entry.id } }),
    onSuccess: () => {
      refresh();
      toast.success("Kept as a memory");
    },
    onError: (error) => toast.error(error?.message || "That could not be kept."),
  });

  const saveNote = useMutation({
    mutationFn: () => addVoiceCheckInNote({ data: { check_in_id: entry.id, note } }),
    onSuccess: () => {
      refresh();
      toast.success("Your note is saved");
    },
    onError: (error) => toast.error(error?.message || "That note could not be saved."),
  });

  return (
    <article className="rounded-3xl border border-border bg-card px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-xl text-foreground">
            {entry.on_date} · {entry.status === "skipped" ? "Set aside" : "Completed"}
          </p>
          <p className="text-sm text-muted-foreground">
            {entry.created_by_name || "Recorded by the patient"}
            {entry.followup_requested ? " · asked for help" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {entry.followup_requested ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warm/20 px-3 py-1 text-sm text-foreground">
              <HandHeart className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              {t("askedForHelp")}
            </span>
          ) : null}
          <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setOpen((current) => !current)} aria-expanded={open}>
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            {open ? "Close" : "Read"}
          </Button>
        </div>
      </div>

      {entry.followup_note ? (
        <p className="mt-3 rounded-2xl bg-warm/10 px-4 py-3 text-base leading-relaxed text-foreground">{entry.followup_note}</p>
      ) : null}

      {open ? (
        <div className="mt-4 space-y-4">
          {entry.transcript ? (
            <div className="rounded-2xl bg-secondary/40 px-4 py-3">
              <p className="text-sm font-medium text-muted-foreground">{t("whatWasSaid")}</p>
              <p className="mt-1 whitespace-pre-line text-base leading-relaxed text-foreground">{entry.transcript}</p>
            </div>
          ) : (
            <p className="text-base text-muted-foreground">{t("nothingWasWrittenDownForThis")}</p>
          )}

          {entry.ai_summary ? (
            <div className="rounded-2xl border border-support/30 bg-support/[0.06] px-4 py-3">
              <p className="text-sm font-medium text-foreground">{t("aiDraftSummary")}</p>
              <p className="mt-1 text-base leading-relaxed text-foreground">{entry.ai_summary}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {entry.summary_approved ? "Approved by a caregiver." : "Not approved yet. Read it before relying on it."}
              </p>
              {canReview && !entry.summary_approved ? (
                <Button
                  size="sm"
                  className="mt-2 rounded-full"
                  onClick={() => approve.mutate()}
                  disabled={approve.isPending}
                >
                  {approve.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
                  Approve this draft
                </Button>
              ) : null}
            </div>
          ) : null}

          {canReview ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => summarize.mutate()}
                  disabled={summarize.isPending || !entry.transcript}
                >
                  {summarize.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
                  {entry.ai_summary ? "Write a new draft" : "Draft a summary"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => keep.mutate()}
                  disabled={keep.isPending || entry.converted_memory_id || !entry.transcript}
                >
                  {entry.converted_memory_id ? "Already a memory" : "Keep as a memory"}
                </Button>
              </div>

              <div className="space-y-2">
                <label htmlFor={`note-${entry.id}`} className="text-sm font-medium text-muted-foreground">
                  {t("yourOwnNoteNeverWrittenBy")}
                </label>
                <Textarea
                  id={`note-${entry.id}`}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={600}
                  className="text-base"
                  placeholder={t("anythingYouWantToRememberAbout")}
                />
                <Button size="sm" className="rounded-full" onClick={() => saveNote.mutate()} disabled={saveNote.isPending}>
                  {t("saveNote")}
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}