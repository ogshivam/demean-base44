import { useState } from "react";
import { Check, Loader2, PenLine, RotateCcw } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { saveOwnTranscript, transcribeOwnRecording } from "@/lib/fns/memories";
import { useLanguage } from "@/lib/language";

/**
 * Writing down a recording the person made themselves.
 *
 * They ask for it, read the words back, correct anything heard wrongly, and only
 * then keep it. The recording is never changed, and nothing is saved before they
 * have seen the text.
 */
export default function MyRecordingTranscript({ assetId, onSaved }) {
  const { t } = useLanguage();
  const [stage, setStage] = useState("idle");
  const [words, setWords] = useState("");
  const [error, setError] = useState("");

  const listen = async () => {
    setError("");
    setStage("working");
    try {
      const result = await transcribeOwnRecording({ data: { asset_id: assetId } });
      setWords(result.transcript || "");
      setStage("review");
    } catch {
      setStage("idle");
      setError("Those words could not be written down just now. Your recording is safe — please try again.");
    }
  };

  const keep = async () => {
    setError("");
    setStage("saving");
    try {
      await saveOwnTranscript({
        data: { asset_id: assetId, transcript: words.trim(), append_to_body: true },
      });
      setStage("idle");
      setWords("");
      onSaved?.();
    } catch {
      setStage("review");
      setError("Those words could not be saved. Please try again.");
    }
  };

  if (stage === "idle") {
    return (
      <div className="mt-3">
        <button
          type="button"
          onClick={listen}
          className="flex min-h-[3.5rem] w-full items-center justify-center gap-2 rounded-2xl border-2 border-border px-5 text-lg font-medium text-foreground transition-colors hover:border-primary/40"
        >
          <PenLine className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          {t("writeDownWhatISaid")}
        </button>
        {error ? (
          <p role="alert" className="mt-2 text-base leading-relaxed text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (stage === "working") {
    return (
      <p role="status" className="mt-3 flex items-center gap-2 text-lg text-muted-foreground">
        <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
        Listening to your recording…
      </p>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      <label htmlFor={`words-${assetId}`} className="block text-lg font-medium text-foreground">
        {t("yourWords")}
      </label>
      <Textarea
        id={`words-${assetId}`}
        value={words}
        onChange={(event) => setWords(event.target.value)}
        rows={6}
        maxLength={6000}
        className="min-h-[9rem] rounded-2xl border-2 border-input bg-card px-4 py-3 text-lg leading-relaxed text-foreground"
      />
      <p className="text-base leading-relaxed text-muted-foreground">
        {t("transcriptHelp")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={keep}
          disabled={stage === "saving" || !words.trim()}
          className="flex min-h-[3.5rem] items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-lg font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {stage === "saving" ? (
            <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Check className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          )}
          Keep these words
        </button>
        <button
          type="button"
          onClick={() => setStage("idle")}
          disabled={stage === "saving"}
          className="flex min-h-[3.5rem] items-center justify-center gap-2 rounded-2xl border-2 border-border px-5 text-lg font-medium text-foreground transition-colors hover:border-primary/40"
        >
          <RotateCcw className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          {t("leaveIt")}
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-base leading-relaxed text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}