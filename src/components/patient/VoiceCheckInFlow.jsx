import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, Mic, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { saveVoiceCheckIn, skipVoiceCheckIn } from "@/lib/fns/voice-checkins";
import { useLanguage } from "@/lib/language";
import { speechLanguageTag } from "@/lib/languages";

/**
 * Mirrors the server's `z.string().max(800)` on each answer
 * (`src/lib/fns/voice-checkins.js`). Without this the textarea accepted an
 * unbounded dictation, the server rejected the whole save, and the patient's
 * words were lost with no message. Keep the two numbers in step.
 */
const ANSWER_MAX = 800;

/**
 * A short chat, entirely the patient's to control: speak or type, hear it read
 * back, delete it, or say "not today" at any point. Nothing is saved until the
 * person has seen exactly what would be saved.
 */
export default function VoiceCheckInFlow({ setup, onSaved }) {
  const { t, language } = useLanguage();
  const questions = setup.questions || [];
  const [step, setStep] = useState(setup.today ? (setup.today.status === "skipped" ? "skipped" : "done") : "intro");
  const [mode, setMode] = useState("speak");
  const [answers, setAnswers] = useState(() =>
    questions.map((question) => setup.today?.answers?.find((a) => a.question === question)?.text || ""),
  );
  const [index, setIndex] = useState(0);
  const [followup, setFollowup] = useState(setup.today?.followup_requested === true);
  const [note, setNote] = useState(setup.today?.followup_note || "");

  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const speech = useSpeechRecognition({
    // Dictating Marathi into an English recogniser returns nonsense, and the
    // patient has no way to see that is what happened - the words simply come
    // back wrong.
    language: speechLanguageTag(language),
    onTranscript: (text) =>
      setAnswers((previous) => {
        const next = [...previous];
        next[indexRef.current] = [next[indexRef.current], text].filter(Boolean).join(" ").trim().slice(0, ANSWER_MAX);
        return next;
      }),
  });

  const save = useMutation({
    mutationFn: (payload) => saveVoiceCheckIn({ data: payload }),
    onSuccess: () => {
      setStep("saved");
      onSaved?.();
    },
  });

  const skip = useMutation({
    mutationFn: () => skipVoiceCheckIn(),
    onSuccess: () => {
      setStep("skipped");
      onSaved?.();
    },
  });

  // A failed save used to stop the spinner and show the same screen, so the
  // patient could not tell their words had not been kept. Their answers stay
  // on screen either way, so retrying never costs them the dictation.
  const saveError = save.isError || skip.isError;

  const setAnswer = (position, value) =>
    setAnswers((previous) => previous.map((item, i) => (i === position ? value.slice(0, ANSWER_MAX) : item)));

  const reset = () => {
    speech.cancel();
    setAnswers(questions.map(() => ""));
    setFollowup(false);
    setNote("");
    setIndex(0);
    setStep("intro");
  };

  const busy = save.isPending || skip.isPending;
  const name = setup.name || "";

  if (step === "skipped") {
    return (
      <section className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
        <p className="font-display text-2xl text-foreground">{t("thatIsFine")}</p>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          {t("nothingSavedDayCarriesOn")}
        </p>
        <Button asChild className="mt-5 min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/today">{t("backToToday")}</Link>
        </Button>
      </section>
    );
  }

  if (step === "saved") {
    return (
      <section className="rounded-3xl border border-success/30 bg-success/[0.06] px-6 py-8 text-center">
        <p className="flex items-center justify-center gap-2 font-display text-2xl text-foreground">
          <Check className="h-6 w-6 text-success" strokeWidth={2.2} aria-hidden="true" />
          {t("savedThankYou")}
        </p>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          {t("familyCanReadInSpace")}
        </p>
        <Button asChild className="mt-5 min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/today">{t("backToToday")}</Link>
        </Button>
      </section>
    );
  }

  if (step === "done") {
    return (
      <section className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
        <p className="font-display text-2xl text-foreground">{t("alreadyChattedToday")}</p>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          {setup.today?.transcript ? t("vcWhatYouSaidSaved") : t("vcNothingMoreNeeded")}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button className="min-h-[3rem] rounded-2xl text-base" onClick={() => setStep("review")}>
            {t("changeWhatISaid")}
          </Button>
          <Button asChild variant="outline" className="min-h-[3rem] rounded-2xl text-base">
            <Link to="/patient/today">{t("backToToday")}</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (step === "intro") {
    return (
      <section className="space-y-6">
        <div className="rounded-3xl border border-accent/25 bg-accent/[0.05] px-6 py-7">
          <p className="font-display text-3xl leading-snug text-foreground">
            {name ? t("vcHelloNamed", { name }) : t("vcHelloAnon")}
          </p>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {t("threeEasyQuestions")}
          </p>
        </div>

        <div className="grid gap-3">
          <Button
            className="min-h-[4rem] rounded-2xl text-xl font-semibold"
            onClick={() => {
              setMode("speak");
              setStep("questions");
            }}
          >
            <Mic className="mr-3 h-6 w-6" strokeWidth={2} aria-hidden="true" />
            {t("speakWithMe")}
          </Button>
          <Button
            variant="outline"
            className="min-h-[4rem] rounded-2xl text-xl font-semibold"
            onClick={() => {
              setMode("type");
              setStep("questions");
            }}
          >
            {t("iWouldRatherType")}
          </Button>
          <Button asChild variant="outline" className="min-h-[4rem] rounded-2xl text-xl font-semibold">
            <Link to="/patient/memories">{t("listenToAMemory")}</Link>
          </Button>
          <Button
            variant="ghost"
            className="min-h-[4rem] rounded-2xl text-xl font-semibold text-muted-foreground"
            onClick={() => skip.mutate()}
            disabled={busy}
          >
            {skip.isPending ? <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {t("vcNotToday")}
          </Button>
        </div>
        {saveError ? (
          <p role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/[0.06] px-4 py-3 text-lg leading-relaxed text-foreground">
            {t("vcSaveFailed")}
          </p>
        ) : null}
      </section>
    );
  }

  if (step === "review") {
    return (
      <section className="space-y-6">
        <div>
          <h1 className="font-display text-3xl text-foreground">{t("hereIsWhatWouldBeSaved")}</h1>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {t("changeOrDeleteAll")}
          </p>
        </div>

        {questions.map((question, position) => (
          <div key={question} className="space-y-2">
            <label htmlFor={`answer-${position}`} className="text-lg font-medium text-foreground">
              {question}
            </label>
            <Textarea
              id={`answer-${position}`}
              value={answers[position] || ""}
              onChange={(event) => setAnswer(position, event.target.value)}
              rows={3}
              maxLength={ANSWER_MAX}
              className="text-lg leading-relaxed"
              placeholder={t("vcNothingSaid")}
            />
          </div>
        ))}

        <div className="rounded-2xl bg-secondary/50 px-4 py-4">
          <label className="flex items-start gap-3 text-lg text-foreground">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 rounded border-input"
              checked={followup}
              onChange={(event) => setFollowup(event.target.checked)}
            />
            {t("askFamilyForHelp")}
          </label>
          {followup ? (
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              maxLength={300}
              className="mt-3 text-base"
              placeholder={t("anythingToKnow")}
              aria-label={t("whatHelpWith")}
            />
          ) : null}
        </div>

        {saveError ? (
          <p role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/[0.06] px-4 py-3 text-lg leading-relaxed text-foreground">
            {t("vcSaveFailed")}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button
            className="min-h-[3.5rem] flex-1 rounded-2xl text-lg font-semibold"
            onClick={() =>
              save.mutate({
                status: "completed",
                answers: questions.map((question, position) => ({ question, text: answers[position] || "" })),
                followup_requested: followup,
                followup_note: note,
              })
            }
            disabled={busy}
          >
            {save.isPending ? <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {t("vcSaveThis")}
          </Button>
          <Button variant="outline" className="min-h-[3.5rem] rounded-2xl text-lg" onClick={reset} disabled={busy}>
            <Trash2 className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {t("deleteEverything")}
          </Button>
        </div>
        <Button
          variant="ghost"
          className="min-h-[3rem] w-full rounded-2xl text-lg text-muted-foreground"
          onClick={() => skip.mutate()}
          disabled={busy}
        >
          {t("vcNotToday")}
        </Button>
      </section>
    );
  }

  const question = questions[index] || "";
  const last = index === questions.length - 1;

  return (
    <section className="space-y-6">
      <p className="text-base font-medium uppercase tracking-brand text-muted-foreground">
        {t("vcQuestionOf", { index: index + 1, total: questions.length })}
      </p>
      <h1 className="font-display text-3xl leading-snug text-foreground">{question}</h1>

      {mode === "speak" ? (
        <div className="space-y-3">
          <Button
            className="min-h-[4rem] w-full rounded-2xl text-xl font-semibold"
            onClick={() => (speech.listening ? speech.stop() : speech.start())}
            aria-pressed={speech.listening}
          >
            {speech.listening ? (
              <Square className="mr-3 h-6 w-6" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Mic className="mr-3 h-6 w-6" strokeWidth={2} aria-hidden="true" />
            )}
            {speech.listening ? t("vcListeningTapWhenDone") : t("vcTapToSpeak")}
          </Button>
          {speech.interimText ? (
            <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-lg leading-relaxed text-foreground">{speech.interimText}</p>
          ) : null}
          {speech.supported === false ? (
            <p role="status" className="text-base leading-relaxed text-muted-foreground">
              {t("browserCannotListenType")}
            </p>
          ) : null}
          {speech.error ? (
            <p role="status" className="text-base leading-relaxed text-muted-foreground">
              {/* speech.error is { titleKey, bodyKey }, not a string: rendering the
                  object itself printed nothing and left the person with a dead
                  microphone and no explanation. */}
              <span className="font-medium text-foreground">{t(speech.error.titleKey)}</span>{" "}
              {t(speech.error.bodyKey)}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        <label htmlFor="answer" className="text-base font-medium text-muted-foreground">
          {mode === "speak" ? t("vcWhatWasHeard") : t("vcYourAnswer")}
        </label>
        <Textarea
          id="answer"
          value={answers[index] || ""}
          onChange={(event) => setAnswer(index, event.target.value)}
          rows={4}
          maxLength={ANSWER_MAX}
          className="text-lg leading-relaxed"
          placeholder={t("vcNothingYet")}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        {index > 0 ? (
          <Button
            variant="outline"
            className="min-h-[3.5rem] rounded-2xl text-lg"
            onClick={() => {
              speech.cancel();
              setIndex((current) => current - 1);
            }}
          >
            {t("vcBack")}
          </Button>
        ) : null}
        <Button
          className="min-h-[3.5rem] flex-1 rounded-2xl text-lg font-semibold"
          onClick={() => {
            speech.cancel();
            if (last) setStep("review");
            else setIndex((current) => current + 1);
          }}
        >
          {last ? t("vcSeeWhatWouldBeSaved") : t("next")}
        </Button>
      </div>
      <Button
        variant="ghost"
        className="min-h-[3rem] w-full rounded-2xl text-lg text-muted-foreground"
        onClick={() => skip.mutate()}
        disabled={busy}
      >
        {t("vcNotToday")}
      </Button>
      {saveError ? (
        <p role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/[0.06] px-4 py-3 text-lg leading-relaxed text-foreground">
          {t("vcSaveFailed")}
        </p>
      ) : null}
    </section>
  );
}