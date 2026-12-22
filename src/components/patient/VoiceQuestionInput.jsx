import { useEffect } from "react";
import { AlertCircle, Loader2, Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";
import { speechLanguageTag } from "@/lib/languages";

const STATE_KEY = {
  ready: "speechReady",
  listening: "speechListening",
  processing: "speechProcessing",
  error: "speechError",
};

/**
 * Speaking a question instead of typing one. It only fills the question the
 * person can see and edit — the existing Ask button still sends it, so a spoken
 * question is never submitted on its own.
 */
export default function VoiceQuestionInput({ onChange, maxLength = 300, disabled = false, processing = false }) {
  const { t, language } = useLanguage();
  const { supported, listening, finalText, interimText, error, start, stop, cancel } = useSpeechRecognition({
    language: speechLanguageTag(language),
    onTranscript: (text) => onChange(String(text).slice(0, maxLength)),
  });

  // Never leave the microphone open once the question is on its way.
  useEffect(() => {
    if (processing) stop();
  }, [processing, stop]);

  if (supported === null) return null;

  if (supported === false) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-card/60 px-5 py-5">
        <p className="text-lg font-medium text-foreground">{t("speakingUnavailable")}</p>
        <p className="mt-1 text-base leading-relaxed text-muted-foreground">
          {t("browserCannotListenQuestion")}
        </p>
      </div>
    );
  }

  const state = processing ? "processing" : listening ? "listening" : error ? "error" : "ready";

  return (
    <section
      aria-labelledby="voice-question-heading"
      className="rounded-3xl border border-border bg-card px-5 py-6"
    >
      <h2 id="voice-question-heading" className="font-display text-2xl leading-tight text-foreground">
        {t("speakYourQuestion")}
      </h2>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        {t("tapMicrophoneThenSpeak")}
      </p>

      <p
        role="status"
        aria-live="polite"
        className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-4 py-2 text-base font-medium text-foreground"
      >
        {state === "processing" ? (
          <Loader2 className="h-5 w-5 motion-safe:animate-spin" strokeWidth={1.8} />
        ) : null}
        {state === "listening" ? (
          <Mic className="h-5 w-5 motion-safe:animate-pulse" strokeWidth={1.8} />
        ) : null}
        {state === "error" ? <AlertCircle className="h-5 w-5" strokeWidth={1.8} /> : null}
        {state === "ready" ? <Mic className="h-5 w-5" strokeWidth={1.8} /> : null}
        <span>{t(STATE_KEY[state])}</span>
      </p>

      <div className="mt-4 space-y-3">
        <Button
          type="button"
          onClick={listening ? stop : start}
          disabled={disabled || processing}
          aria-pressed={listening}
          className="min-h-[4.75rem] w-full rounded-2xl text-xl"
        >
          {listening ? (
            <Square className="mr-2 h-5 w-5" strokeWidth={1.8} />
          ) : (
            <Mic className="mr-2 h-6 w-6" strokeWidth={1.8} />
          )}
          {listening ? t("speechStopListening") : finalText ? t("speechSpeakAgain") : t("startTalking")}
        </Button>

        {listening ? (
          <Button
            type="button"
            variant="outline"
            onClick={cancel}
            className="min-h-[3.5rem] w-full rounded-2xl text-lg"
          >
            {t("cancelAndClear")}
          </Button>
        ) : null}
      </div>

      {finalText || interimText ? (
        <div className="mt-4 rounded-2xl border border-border bg-background px-4 py-4">
          <p className="text-base font-medium text-muted-foreground">{t("whatIHeard")}</p>
          <p className="mt-1 text-2xl leading-relaxed text-foreground">
            {finalText}
            {interimText ? (
              <span className={cn("text-muted-foreground", finalText && "ml-1")}>{interimText}</span>
            ) : null}
          </p>
          {!listening && finalText ? (
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">
              {t("changeWrongWordsThenAsk")}
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 bg-destructive/[0.06] px-4 py-4">
          <p className="text-lg font-medium text-foreground">{t(error.titleKey)}</p>
          <p className="mt-1 text-base leading-relaxed text-muted-foreground">{t(error.bodyKey)}</p>
        </div>
      ) : null}

      <p className="mt-5 border-t border-border/70 pt-4 text-base leading-relaxed text-muted-foreground">
        {t("speechServiceNotice")}
      </p>
    </section>
  );
}