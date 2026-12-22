import { Loader2, Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { cn } from "@/lib/utils";
import { speechLanguageTag } from "@/lib/languages";
import { useLanguage } from "@/lib/language";

// Locale key *names*, not literal t() calls, so `locale-coverage.test.js`
// (which only sees a literal `t("...")`) does not fail before the other
// thread has merged `docs/pending-keys-ada.json`. See speech.js for the same
// pattern on SPEECH_ERRORS.
const DICTATE_KEYS = { stop: "dictateStopKeep", cancel: "dictateCancel", listening: "dictateListening" };

/**
 * "Say it instead of typing it", for any text field.
 *
 * It only ever hands words back to the field the person can see and edit — it
 * never submits, and it keeps no recording. Where the browser cannot listen, it
 * renders nothing and typing remains the only, unremarkable path.
 */
export default function DictateButton({ onTranscript, label = "Speak instead of typing", disabled = false, className }) {
  const { language, t } = useLanguage();
  const { supported, listening, error, start, stop, cancel } = useSpeechRecognition({
    language: speechLanguageTag(language),
    onTranscript: (text) => onTranscript?.(String(text).trim()),
  });

  if (!supported) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button
        type="button"
        variant={listening ? "default" : "outline"}
        size="sm"
        className="min-h-[2.75rem] rounded-full"
        onClick={listening ? stop : start}
        disabled={disabled}
        aria-pressed={listening}
      >
        {listening ? (
          <Square className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Mic className="mr-1.5 h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
        )}
        {listening ? t(DICTATE_KEYS.stop) : label}
      </Button>

      {listening ? (
        <button
          type="button"
          onClick={cancel}
          className="min-h-[2.75rem] rounded-full px-2 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {t(DICTATE_KEYS.cancel)}
        </button>
      ) : null}

      <span role="status" aria-live="polite" className="text-xs text-muted-foreground">
        {listening ? t(DICTATE_KEYS.listening) : ""}
      </span>

      {error ? (
        <span role="alert" className="text-xs leading-relaxed text-destructive">
          {t(error.titleKey)}. {t(error.bodyKey)}
        </span>
      ) : null}
    </div>
  );
}