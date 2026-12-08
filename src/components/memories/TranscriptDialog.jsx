import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { saveTranscript } from "@/lib/fns/memories";
import { useLanguage } from "@/lib/language";

/**
 * A transcript is only ever a suggestion: nothing is written to the memory
 * until a caregiver reads it, can edit it, and chooses to keep it.
 */
export default function TranscriptDialog({ open, onOpenChange, assetId, draft, onDraftChange }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: (appendToBody) =>
      saveTranscript({
        data: { asset_id: assetId, transcript: draft.trim(), append_to_body: appendToBody },
      }),
    onSuccess: (_result, appendToBody) => {
      queryClient.invalidateQueries({ queryKey: ["memory"] });
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(appendToBody ? "Added to the story" : "Transcript saved");
      onOpenChange(false);
    },
    onError: () => setError("That transcript could not be saved. Please try again."),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => (save.isPending ? null : onOpenChange(next))}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{t("checkTheTranscript")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            A transcription service wrote this from the recording, so it may mishear names or places. Edit anything that is
            wrong. Nothing is kept until you choose.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Textarea
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            rows={9}
            maxLength={6000}
            aria-label={t("transcript")}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter className="mt-2 flex-wrap gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Discard
          </Button>
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => save.mutate(false)}
            disabled={!draft.trim() || save.isPending}
          >
            {t("keepTranscriptOnly")}
          </Button>
          <Button className="rounded-full px-6" onClick={() => save.mutate(true)} disabled={!draft.trim() || save.isPending}>
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Add to the story
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}