import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import TranscriptDialog from "@/components/memories/TranscriptDialog";
import { Button } from "@/components/ui/button";
import { deleteVoiceNote, transcribeVoiceNote } from "@/lib/fns/memories";
import { useLanguage } from "@/lib/language";

function clock(seconds) {
  if (!seconds) return "";
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
}

export default function VoiceNotePlayer({ asset, src, canEdit = false }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [showTranscript, setShowTranscript] = useState(false);
  const [draft, setDraft] = useState("");
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = useMutation({
    mutationFn: () => deleteVoiceNote({ data: { asset_id: asset.id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["memory"] });
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      toast.success(t("recordingRemoved"));
    },
    onError: () => toast.error(t("thatRecordingCouldNotBeRemoved")),
  });

  const transcribe = async () => {
    setError("");
    setBusy(true);
    try {
      const { transcript } = await transcribeVoiceNote({ data: { asset_id: asset.id } });
      if (!transcript) {
        setError(t("nothingWasHeardInThatRecording"));
        return;
      }
      setDraft(transcript);
      setTranscriptOpen(true);
    } catch {
      setError(t("thatRecordingCouldNotBeTranscribed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3">
      {src ? (
        <audio controls preload="none" src={src} className="w-full" aria-label={asset.caption || t("voiceNote")} />
      ) : (
        <div className="h-10 w-full animate-pulse rounded-lg bg-secondary" />
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {asset.caption || t("voiceNote")}
          {asset.duration_seconds ? ` · ${clock(asset.duration_seconds)}` : ""}
        </p>
        <div className="flex items-center gap-1">
          {asset.transcript ? (
            <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setShowTranscript((current) => !current)}>
              {showTranscript ? t("hideTranscript") : t("showTranscript")}
            </Button>
          ) : null}
          {canEdit ? (
            <>
              <Button variant="ghost" size="sm" className="rounded-full" onClick={transcribe} disabled={busy}>
                {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.8} />}
                {asset.transcript ? t("transcribeAgain") : "Transcribe"}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmOpen(true)}
                aria-label={t("removeRecording")}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {showTranscript && asset.transcript ? (
        <p className="mt-2 whitespace-pre-line border-t border-border/70 pt-2 text-sm leading-relaxed text-foreground/80">
          {asset.transcript}
        </p>
      ) : null}

      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}

      <TranscriptDialog
        open={transcriptOpen}
        onOpenChange={setTranscriptOpen}
        assetId={asset.id}
        draft={draft}
        onDraftChange={setDraft}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("removeThisRecording")}
        description={t("theRecordingWillBeRemovedFrom")}
        confirmLabel={t("removeRecording")}
        destructive
        onConfirm={() => remove.mutateAsync()}
      />
    </div>
  );
}