import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { describeRecurrence } from "@/lib/recurrence";
import { saveReminder } from "@/lib/fns/reminders";
import { parseReminderRequest } from "@/lib/fns/reminder-ai";
import { forgetReminderRequest, reminderRequestId } from "@/lib/reminder-request-id";
import { useLanguage } from "@/lib/language";

/**
 * Describing a reminder in your own words. The sentence is only ever a proposal:
 * nothing is created until the caregiver confirms the details on screen.
 */
export default function NaturalReminderDialog({ open, onOpenChange, initialText = "", onSaved, sourceRequestId, existingRequestId }) {
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const [proposal, setProposal] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setText(initialText);
      return;
    }
    setText("");
    setResult(null);
    setProposal(null);
    setError("");
  }, [open, initialText]);

  const parse = useMutation({
    mutationFn: () => parseReminderRequest({ data: { text: text.trim(), language } }),
    onSuccess: (parsed) => {
      setError("");
      setResult(parsed);
      setProposal(parsed.understood ? { ...parsed.reminder } : null);
    },
    onError: (parseError) => setError(parseError?.message || "That could not be worked out just now."),
  });

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
          title: proposal.title.trim(),
          note: proposal.note || "",
          time_of_day: proposal.time_of_day,
          recurrence: proposal.recurrence,
          weekday: proposal.weekday,
          month_day: proposal.month_day,
          interval_unit: proposal.interval_unit,
          interval_count: proposal.interval_count,
          date: proposal.recurrence === "once" || proposal.recurrence === "custom" ? proposal.date : "",
          end_date: proposal.recurrence === "once" ? "" : proposal.end_date || "",
          priority: proposal.priority,
          requires_ack: true,
          active: true,
      };
      const { requestId: generatedId, storageKey } = await reminderRequestId(fields);
      const saved = await saveReminder({ data: { ...fields, request_id: existingRequestId || generatedId, ...(sourceRequestId ? { reminder_request_id: sourceRequestId } : {}) } });
      forgetReminderRequest(storageKey);
      return saved;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["today"] });
      onSaved?.(saved);
      if (saved.notice_pending) toast.warning("Reminder added, but the notification could not be confirmed.");
      else toast.success("Reminder added");
      onOpenChange(false);
    },
    onError: (saveError) => setError(saveError?.message || "That reminder could not be saved."),
  });

  const ready = proposal && proposal.title.trim() && /^([01]\d|2[0-3]):[0-5]\d$/.test(proposal.time_of_day);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Describe it in your own words</DialogTitle>
          <DialogDescription className="leading-relaxed">
            For example: “Remind me to call my daughter tomorrow at 6 PM.” You will see what was understood before
            anything is saved.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="natural-reminder">What should Demean remember?</Label>
            <Textarea
              id="natural-reminder"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setResult(null);
                setProposal(null);
              }}
              rows={3}
              maxLength={300}
              placeholder="Remind me to call my daughter tomorrow at 6 PM."
            />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full rounded-full"
            onClick={() => parse.mutate()}
            disabled={parse.isPending || text.trim().length < 3}
          >
            {parse.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            )}
            {parse.isPending ? "Working it out…" : "Work out the reminder"}
          </Button>

          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            {parse.isPending ? "Reading what you wrote." : ""}
          </p>

          {result && !result.understood ? (
            <div className="rounded-2xl border border-warm/60 bg-warm/15 px-4 py-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <AlertCircle className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                One thing is missing
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground/85">{result.question}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Add that to your sentence above and work it out again — nothing has been saved.
              </p>
            </div>
          ) : null}

          {proposal ? (
            <div className="rounded-2xl border border-accent/40 bg-accent/[0.06] px-4 py-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                What was understood
              </p>

              <div className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="proposed-title" className="text-xs">
                    Reminder
                  </Label>
                  <Input
                    id="proposed-title"
                    value={proposal.title}
                    maxLength={120}
                    onChange={(event) => setProposal((current) => ({ ...current, title: event.target.value }))}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="proposed-time" className="text-xs">
                      Time
                    </Label>
                    <Input
                      id="proposed-time"
                      type="time"
                      value={proposal.time_of_day}
                      onChange={(event) => setProposal((current) => ({ ...current, time_of_day: event.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="proposed-date" className="text-xs">
                      Repeats
                    </Label>
                    <p
                      id="proposed-date"
                      className="flex min-h-[2.5rem] items-center rounded-md border border-border bg-card px-3 text-sm text-foreground"
                    >
                      {describeRecurrence(proposal)}
                    </p>
                  </div>
                </div>

                {proposal.recurrence === "once" || proposal.recurrence === "custom" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="proposed-date-input" className="text-xs">
                      {proposal.recurrence === "once" ? "Date" : "Starting from"}
                    </Label>
                    <Input
                      id="proposed-date-input"
                      type="date"
                      value={proposal.date}
                      onChange={(event) => setProposal((current) => ({ ...current, date: event.target.value }))}
                    />
                  </div>
                ) : null}

                {proposal.note ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">{proposal.note}</p>
                ) : null}
              </div>

              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Nothing is saved until you press Save. Correct anything that was heard wrongly.
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm leading-relaxed text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button
            className="rounded-full px-6"
            onClick={() => save.mutate()}
            disabled={!ready || save.isPending}
          >
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
            Save reminder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}