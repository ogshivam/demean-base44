import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";
import { useEffect, useRef, useState } from "react";
import { Mic, RotateCcw, Square, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

const MAX_SECONDS = 300;

const clock = (total) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;

/**
 * Recording a memory in your own voice, at patient pace.
 *
 * One large control at a time, the elapsed time in words, and a plain player so
 * the recording can be heard before it is kept. Nothing leaves the device until
 * the memory is saved, and the file is stored privately.
 */
export default function PatientVoiceRecorder({ clip, onChange }) {
  const { language } = useLanguage();
  const tr = (text, params) => patientText(language, text, params);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const clearTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(
    () => () => {
      clearTimer();
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
      stopTracks();
    },
    [],
  );

  const stop = () => {
    clearTimer();
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    setRecording(false);
  };

  const start = async () => {
    setError("");
    if (typeof window === "undefined" || !window.MediaRecorder) {
      setError(tr('This browser cannot record sound. You can still type your memory, or use Chrome or Safari.'));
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
        onChange({ blob, url: URL.createObjectURL(blob) });
        stopTracks();
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      setSeconds(0);
      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS) stop();
      }, 1000);
    } catch {
      setError(tr('Demean could not reach the microphone. Allow the microphone for this site, then try again.'));
      stopTracks();
      setRecording(false);
    }
  };

  return (
    <div className="rounded-3xl border border-border bg-card px-5 py-5">
      <p className="text-lg font-semibold text-foreground">{tr('Say it in your own voice')}</p>
      <p className="mt-1 text-base leading-relaxed text-muted-foreground">
        {tr('Speak as long as you like. You can listen to it before you save.')}
      </p>

      {recording ? (
        <button
          type="button"
          onClick={stop}
          className="mt-4 flex min-h-[4rem] w-full items-center justify-center gap-3 rounded-2xl bg-destructive px-6 text-xl font-semibold text-destructive-foreground transition-opacity hover:opacity-90"
        >
          <Square className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          {tr('Stop recording')}
        </button>
      ) : clip ? null : (
        <button
          type="button"
          onClick={start}
          className="mt-4 flex min-h-[4rem] w-full items-center justify-center gap-3 rounded-2xl bg-accent px-6 text-xl font-semibold text-accent-foreground transition-opacity hover:opacity-90"
        >
          <Mic className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          {tr('Record my voice')}
        </button>
      )}

      <p role="status" aria-live="polite" className={cn("mt-3 text-base font-medium text-foreground", !recording && "sr-only")}>
        {recording ? tr("Recording. {{time}} so far.", { time: clock(seconds) }) : ""}
      </p>
      {recording ? (
        <p aria-hidden="true" className="mt-1 text-2xl font-semibold tabular-nums text-destructive">
          {clock(seconds)}
        </p>
      ) : null}

      {clip && !recording ? (
        <div className="mt-4 space-y-3">
          <p className="text-base font-medium text-foreground">{tr('This is your recording')}</p>
          <audio src={clip.url} controls aria-label={tr("Listen to your recording")} className="w-full" />
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setSeconds(0);
                start();
              }}
              className="flex min-h-[3.5rem] items-center justify-center gap-2 rounded-2xl border-2 border-border px-4 text-lg font-medium text-foreground transition-colors hover:border-primary/40"
            >
              <RotateCcw className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              {tr('Record again')}
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setSeconds(0);
              }}
              className="flex min-h-[3.5rem] items-center justify-center gap-2 rounded-2xl border-2 border-border px-4 text-lg font-medium text-foreground transition-colors hover:border-destructive/40"
            >
              <Trash2 className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              {tr('Remove it')}
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-base leading-relaxed text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
