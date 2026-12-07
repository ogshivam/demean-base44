import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, Mic, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { saveVoiceCheckIn, skipVoiceCheckIn } from "@/lib/fns/voice-checkins";

/**
 * A short chat, entirely the patient's to control: speak or type, hear it read
 * back, delete it, or say "not today" at any point. Nothing is saved until the
 * person has seen exactly what would be saved.
 */
export default function VoiceCheckInFlow({ setup, onSaved }) {
  const { language } = useLanguage();
  const tr = (text, params) => patientText(language, text, params);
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
    language: { en: "en-IN", hi: "hi-IN", mr: "mr-IN" }[language] || "en-IN",
    onTranscript: (text) =>
      setAnswers((previous) => {
        const next = [...previous];
        next[indexRef.current] = [next[indexRef.current], text].filter(Boolean).join(" ").trim();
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

  const setAnswer = (position, value) =>
    setAnswers((previous) => previous.map((item, i) => (i === position ? value : item)));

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
  const tooLong = answers.some((answer) => answer.length > 800);
  const actionError = (save.isError || skip.isError) ? <p role="alert" className="text-lg text-destructive">{tr('That did not work. Your answers are still here; please try again.')}</p> : null;

  if (step === "skipped") {
    return (
      <section className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
        <p className="font-display text-2xl text-foreground">{tr('That is completely fine.')}</p>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          {tr('Nothing was saved. The day carries on as it was.')}
        </p>
        <Button asChild className="mt-5 min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/today">{tr('Back to today')}</Link>
        </Button>
      </section>
    );
  }

  if (step === "saved") {
    return (
      <section className="rounded-3xl border border-success/30 bg-success/[0.06] px-6 py-8 text-center">
        <p className="flex items-center justify-center gap-2 font-display text-2xl text-foreground">
          <Check className="h-6 w-6 text-success" strokeWidth={2.2} aria-hidden="true" />
          {tr('Saved. Thank you.')}
        </p>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          {tr('Your family can read what you said, only inside your own care space.')}
        </p>
        <Button asChild className="mt-5 min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/today">{tr('Back to today')}</Link>
        </Button>
      </section>
    );
  }

  if (step === "done") {
    return (
      <section className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
        <p className="font-display text-2xl text-foreground">{tr('You have already had a chat today.')}</p>
        <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
          {tr(setup.today?.transcript ? "What you said is saved below in your family's check-in page." : "Nothing more is needed today.")}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button className="min-h-[3rem] rounded-2xl text-base" onClick={() => setStep("review")}>
            {tr('Change what I said')}
          </Button>
          <Button asChild variant="outline" className="min-h-[3rem] rounded-2xl text-base">
            <Link to="/patient/today">{tr('Back to today')}</Link>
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
            {tr("Hello{{name}}. Would you like to have a short chat?", { name: name ? ` ${name}` : "" })}
          </p>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {tr('Three easy questions. You can stop whenever you like, and nothing is kept until you say so.')}
          </p>
        </div>

        <div className="grid gap-3">
          {actionError}
          <Button
            className="min-h-[4rem] rounded-2xl text-xl font-semibold"
            onClick={() => {
              setMode("speak");
              setStep("questions");
            }}
          >
            <Mic className="mr-3 h-6 w-6" strokeWidth={2} aria-hidden="true" />
            {tr('Speak with me')}
          </Button>
          <Button
            variant="outline"
            className="min-h-[4rem] rounded-2xl text-xl font-semibold"
            onClick={() => {
              setMode("type");
              setStep("questions");
            }}
          >
            {tr('I would rather type')}
          </Button>
          <Button asChild variant="outline" className="min-h-[4rem] rounded-2xl text-xl font-semibold">
            <Link to="/patient/memories">{tr('Listen to a memory instead')}</Link>
          </Button>
          <Button
            variant="ghost"
            className="min-h-[4rem] rounded-2xl text-xl font-semibold text-muted-foreground"
            onClick={() => skip.mutate()}
            disabled={busy}
          >
            {skip.isPending ? <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {tr('Not today')}
          </Button>
        </div>
      </section>
    );
  }

  if (step === "review") {
    return (
      <section className="space-y-6">
        <div>
          <h1 className="font-display text-3xl text-foreground">{tr('Here is what would be saved')}</h1>
          <p className="mt-2 text-lg leading-relaxed text-muted-foreground">
            {tr('Change anything you like, or delete it all. Only your family in this care space can read it.')}
          </p>
        </div>

        {questions.map((question, position) => (
          <div key={question} className="space-y-2">
            <label htmlFor={`answer-${position}`} className="text-lg font-medium text-foreground">
              {tr(question)}
            </label>
            <Textarea
              id={`answer-${position}`}
              value={answers[position] || ""}
              onChange={(event) => setAnswer(position, event.target.value)}
              rows={3}
              maxLength={800}
              className="text-lg leading-relaxed"
              placeholder={tr("Nothing said — that is fine too.")}
            />
          </div>
        ))}
        {tooLong ? <p role="alert" className="text-lg text-destructive">{tr('An answer is too long. Please shorten it to 800 characters before saving.')}</p> : null}
        {actionError}

        <div className="rounded-2xl bg-secondary/50 px-4 py-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-lg text-foreground">
            <input
              type="checkbox"
              className="h-6 w-6 shrink-0 rounded border-input"
              checked={followup}
              onChange={(event) => setFollowup(event.target.checked)}
            />
            {tr('Ask my family for help with something today')}
          </label>
          {followup ? (
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              maxLength={300}
              className="mt-3 text-base"
              placeholder={tr("Anything you would like them to know?")}
              aria-label={tr("What would you like help with?")}
            />
          ) : null}
        </div>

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
            disabled={busy || tooLong}
          >
            {save.isPending ? <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {tr('Save this')}
          </Button>
          <Button variant="outline" className="min-h-[3.5rem] rounded-2xl text-lg" onClick={reset} disabled={busy}>
            <Trash2 className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            {tr('Delete everything')}
          </Button>
        </div>
        <Button
          variant="ghost"
          className="min-h-[3rem] w-full rounded-2xl text-lg text-muted-foreground"
          onClick={() => skip.mutate()}
          disabled={busy}
        >
          {tr('Not today')}
        </Button>
      </section>
    );
  }

  const question = questions[index] || "";
  const last = index === questions.length - 1;

  return (
    <section className="space-y-6">
      <p className="text-base font-medium uppercase tracking-brand text-muted-foreground">
        {tr("Question {{current}} of {{total}}", { current: index + 1, total: questions.length })}
      </p>
      <h1 className="font-display text-3xl leading-snug text-foreground">{tr(question)}</h1>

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
            {tr(speech.listening ? "I am listening — tap when you are done" : "Tap to speak")}
          </Button>
          {speech.interimText ? (
            <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-lg leading-relaxed text-foreground">{speech.interimText}</p>
          ) : null}
          {speech.supported === false ? (
            <p role="status" className="text-base leading-relaxed text-muted-foreground">
              {tr('This browser cannot listen. You can type your answer instead.')}
            </p>
          ) : null}
          {speech.error ? (
            <p role="status" className="text-base leading-relaxed text-muted-foreground">
              {speech.error}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        <label htmlFor="answer" className="text-base font-medium text-muted-foreground">
          {tr(mode === "speak" ? "What was heard — change it if you like" : "Your answer")}
        </label>
        <Textarea
          id="answer"
          value={answers[index] || ""}
          onChange={(event) => setAnswer(index, event.target.value)}
          rows={4}
          maxLength={800}
          className="text-lg leading-relaxed"
          placeholder={tr("Nothing here yet — that is fine too.")}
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
            {tr('Back')}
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
          {tr(last ? "See what would be saved" : "Next")}
        </Button>
      </div>
      {actionError}
      <Button
        variant="ghost"
        className="min-h-[3rem] w-full rounded-2xl text-lg text-muted-foreground"
        onClick={() => skip.mutate()}
        disabled={busy}
      >
        {tr("Not today")}
      </Button>
    </section>
  );
}
