import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, HandHeart, Pause, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Image } from "@/components/ui/image";
import { useLanguage } from "@/lib/language";
import { ASSISTANCE_LEVELS, clampStep, isLastStep, nextStep, previousStep } from "@/lib/guided-steps";

/**
 * One instruction at a time. Narration is optional and native (the browser's
 * own speech synthesis — no audio file to record or store), the familiar
 * photograph is the routine's existing cue, and nothing here ever marks the
 * routine done on its own: that is always an explicit confirmation.
 */
export default function GuidedRoutineView({
  open,
  onOpenChange,
  routine,
  url,
  initialStep = 0,
  busy = false,
  helpStatus = "",
  onSaveStep,
  onHelp,
  onComplete,
}) {
  const { t } = useLanguage();
  const total = routine?.steps?.length || 0;
  const [index, setIndex] = useState(clampStep(initialStep, total));
  const [speaking, setSpeaking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const synthRef = useRef(typeof window !== "undefined" ? window.speechSynthesis : null);

  useEffect(() => {
    if (open) {
      setIndex(clampStep(initialStep, total));
      setConfirming(false);
    }
  }, [open, initialStep, total]);

  useEffect(() => {
    // Leaving the dialog, or moving to another step, stops any narration in
    // flight rather than letting it talk over the next instruction.
    return () => synthRef.current?.cancel();
  }, [index, open]);

  const step = routine?.steps?.[index] || "";

  const speak = () => {
    const synth = synthRef.current;
    if (!synth) return; // Not every browser offers speech synthesis; the step is still readable as text.
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(step);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  };

  const stopSpeaking = () => {
    synthRef.current?.cancel();
    setSpeaking(false);
  };

  const goNext = () => {
    stopSpeaking();
    if (isLastStep(index, total)) {
      setConfirming(true);
      return;
    }
    const value = nextStep(index, total);
    setIndex(value);
    onSaveStep?.(value);
  };

  const goPrevious = () => {
    stopSpeaking();
    setConfirming(false);
    const value = previousStep(index, total);
    setIndex(value);
    onSaveStep?.(value);
  };

  if (!routine) return null;

  return (
    <Dialog open={open} onOpenChange={(value) => { stopSpeaking(); onOpenChange(value); }}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-3xl p-6">
        <DialogTitle className="font-display text-2xl leading-snug text-foreground">{routine.name}</DialogTitle>

        {!confirming ? (
          <div className="mt-4 space-y-5">
            <p className="text-lg font-medium text-muted-foreground">
              {t("stepOf", { current: index + 1, total })}
            </p>

            {url ? (
              <Image src={url} alt={routine.cue?.title || ""} className="aspect-[4/3] w-full rounded-2xl object-cover" />
            ) : null}

            <p className="text-3xl font-medium leading-snug text-foreground">{step}</p>

            <Button
              variant="outline"
              onClick={speaking ? stopSpeaking : speak}
              className="min-h-[3.5rem] w-full rounded-2xl text-lg"
              disabled={!synthRef.current}
            >
              {speaking ? (
                <Pause className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Volume2 className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              )}
              {speaking ? t("pauseNarration") : t("playNarration")}
            </Button>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                onClick={goPrevious}
                disabled={index === 0}
                className="min-h-[3.75rem] rounded-2xl text-lg"
              >
                <ArrowLeft className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                {t("previousStep")}
              </Button>
              <Button onClick={goNext} className="min-h-[3.75rem] rounded-2xl text-lg">
                {isLastStep(index, total) ? t("confirmDoneAction") : t("nextStep")}
                <ArrowRight className="ml-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              </Button>
            </div>

            <Button
              variant="outline"
              onClick={() => onHelp?.()}
              disabled={busy}
              className="min-h-[3.5rem] w-full rounded-2xl text-lg"
            >
              <HandHeart className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              {t("askHelp")}
            </Button>
            {helpStatus ? (
              <p role="status" aria-live="polite" className="text-lg leading-relaxed text-foreground/80">
                {helpStatus}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <p className="text-xl leading-relaxed text-foreground">{t("howMuchHelp")}</p>
            <div className="space-y-3">
              {ASSISTANCE_LEVELS.map((level) => (
                <Button
                  key={level}
                  onClick={() => onComplete?.(level)}
                  disabled={busy}
                  className="min-h-[3.75rem] w-full rounded-2xl text-lg"
                  variant={level === "alone" ? "default" : "outline"}
                >
                  {t(`helpLevel_${level}`)}
                </Button>
              ))}
            </div>
            <Button
              variant="ghost"
              onClick={() => setConfirming(false)}
              className="min-h-[3rem] w-full rounded-2xl text-base"
            >
              <X className="mr-2 h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              {t("goBack")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
