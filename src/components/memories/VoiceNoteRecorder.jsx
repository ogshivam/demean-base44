import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { addVoiceNote } from "@/lib/fns/memories";
import { useLanguage } from "@/lib/language";

const MAX_SECONDS = 300;

function clock(total) {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Records a short voice note in the browser and uploads it to private storage.
 * The recording is never sent anywhere else until a caregiver explicitly asks
 * for a transcript.
 */
export default function VoiceNoteRecorder({ memoryId, open, onOpenChange }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const [status, setStatus] = useState("idle");
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState(null);
  const [error, setError] = useState("");

  // The object URL for the preview is released as soon as the clip changes.
  useEffect(() => {
    if (!clip?.url) return undefined;
    return () => URL.revokeObjectURL(clip.url);
  }, [clip]);

  useEffect(() => {
    if (open) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStatus("idle");
    setSeconds(0);
    setClip(null);
    setError("");
  }, [open]);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  };

  const start = async () => {
    setError("");
    if (typeof window === "undefined" || !window.MediaRecorder) {
      setError("This browser cannot record audio. Try Chrome, Safari or Edge.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) =>
        window.MediaRecorder.isTypeSupported?.(type),
      );
      const recorder = new MediaRecorder(stream, preferred ? { mimeType: preferred } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setClip({ blob, url: URL.createObjectURL(blob) });
        setStatus("ready");
        stopTracks();
      };
      recorder.start();
      recorderRef.current = recorder;
      setStatus("recording");
      setSeconds(0);
      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS) stop();
      }, 1000);
    } catch {
      setError("Demean could not reach the microphone. Allow microphone access for this site and try again.");
      stopTracks();
      setStatus("idle");
    }
  };

  const reset = () => {
    stop();
    setClip(null);
    setStatus("idle");
    setSeconds(0);
    setError("");
  };

  const save = useMutation({
    mutationFn: async () => {
      const extension = clip.blob.type.includes("mp4") ? "m4a" : "webm";
      const file = new File([clip.blob], `voice-note.${extension}`, { type: clip.blob.type });
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      return addVoiceNote({ data: { memory_id: memoryId, file_uri, duration_seconds: seconds } });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["memory"] });
      queryClient.invalidateQueries({ queryKey: ["memories"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Voice note saved");
      onOpenChange(false);
    },
    onError: () => setError("That recording could not be saved. Please try again."),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => (save.isPending ? null : onOpenChange(next))}>
      <DialogContent className="rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{t("addAVoiceNote")}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            Speak the way you would to them. Recordings are stored privately (stored privately) and stay inside this care
            space.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {status === "idle" ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
              <Button className="rounded-full px-6" onClick={start}>
                <Mic className="mr-2 h-4 w-4" strokeWidth={1.8} />
                {t("startRecording")}
              </Button>
              <p className="mt-4 text-xs text-muted-foreground">{t("upToFiveMinutes")}</p>
            </div>
          ) : null}

          {status === "recording" ? (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/[0.06] px-6 py-10 text-center">
              <p className="flex items-center justify-center gap-2 font-display text-3xl text-foreground">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive" />
                {clock(seconds)}
              </p>
              <Button variant="outline" className="mt-5 rounded-full" onClick={stop}>
                <Square className="mr-2 h-3.5 w-3.5" strokeWidth={2} />
                Stop
              </Button>
            </div>
          ) : null}

          {status === "ready" ? (
            <div className="space-y-3">
              <audio controls src={clip.url} className="w-full" aria-label={t("yourRecording")} />
              <p className="text-xs text-muted-foreground">{clock(seconds)} recorded.</p>
              <Button variant="ghost" size="sm" className="rounded-full" onClick={reset} disabled={save.isPending}>
                {t("recordAgain")}
              </Button>
            </div>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button className="rounded-full px-6" onClick={() => save.mutate()} disabled={!clip || save.isPending}>
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save voice note
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}