import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import LiveStatus from "@/components/patient/LiveStatus";
import VoiceQuestionInput from "@/components/patient/VoiceQuestionInput";
import NaturalReminderDialog from "@/components/reminders/NaturalReminderDialog";
import ReminderRequests from "@/components/reminders/ReminderRequests";
import CompanionReminderDraftCard from "@/components/patient/CompanionReminderDraftCard";
import CompanionCallCard from "@/components/patient/CompanionCallCard";
import { askCompanion, getCompanion } from "@/lib/fns/companion";
import { useLanguage } from "@/lib/language";
import { sendReminderRequest } from "@/lib/fns/reminder-requests";

export const Route = createFileRoute("/_authed/patient/companion")({
  head: () => ({ meta: [{ title: "Ask about your life — Demean" }] }),
  validateSearch: (search) => ({ q: typeof search.q === "string" ? search.q : undefined }),
  component: CompanionPage,
});

function CompanionPage() {
  const { language, t } = useLanguage();
  const { data } = useQuery({ queryKey: ["companion"], queryFn: () => getCompanion() });
  const [question, setQuestion] = useState("");
  const [exchange, setExchange] = useState(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderText, setReminderText] = useState("");
  const hasRecords = data?.has_records ?? data?.has_memories;

  const ask = useMutation({
    mutationFn: (text) => askCompanion({ data: { question: text, language } }),
    onSuccess: (result, text) => {
      setExchange({ question: text, ...result });
      setQuestion("");
    },
  });

  const requestReminder = useMutation({
    mutationFn: (wording) => sendReminderRequest({ data: { wording } }),
    onSuccess: (result, wording) => { setExchange({ question: wording, answer: result.duplicate ? "That request is already waiting for your family." : result.notified ? "Your request is waiting for family review. The reminder is not saved yet." : "Your request was saved, but I could not notify your family. Please tell them directly.", grounded: true }); setQuestion(""); },
  });

  const submit = (text) => {
    const clean = text.trim();
    if (clean.length < 2 || ask.isPending || requestReminder.isPending) return;
    if (data?.role === "patient" && /^(?:please\s+)?(?:remind me to|set (?:a )?reminder to|create (?:a )?reminder to)\b/i.test(clean)) {
      requestReminder.mutate(clean);
      return;
    }
    if (data?.can_create_reminder && /^(?:please\s+)?(?:remind me to|set (?:a )?reminder to|create (?:a )?reminder to)\b/i.test(clean)) {
      setReminderText(clean);
      setReminderOpen(true);
      return;
    }
    ask.mutate(clean);
  };

  // Arriving from a person's card asks the question once, in their own words.
  const { q } = Route.useSearch();
  const asked = useRef(false);
  useEffect(() => {
    if (!q || asked.current) return;
    asked.current = true;
    submit(q);
  }, [q]);

  if (exchange) {
    return (
      <div className="space-y-6 pt-2">
        <LiveStatus>{t("answerReady")}</LiveStatus>
        <h1 className="font-display text-3xl leading-tight text-foreground">{exchange.question}</h1>

        <div className="rounded-3xl border border-border bg-card px-6 py-7">
          <p className="whitespace-pre-line text-2xl leading-relaxed text-foreground">{exchange.answer}</p>
          {exchange.grounded || exchange.limited ? null : (
            <p className="mt-4 border-t border-border/70 pt-4 text-base text-muted-foreground">
              {t("noAnswerMemory")}
            </p>
          )}

          {exchange.sources?.length ? (
            <div className="mt-4 border-t border-border/70 pt-4">
              <p className="text-base text-muted-foreground">{t("fromMemories")}</p>
              <ul className="mt-2 space-y-1">
                {exchange.sources.map((source) => (
                  <li key={`${source.type}-${source.title}`}>
                    {source.type === "memory" && source.id ? (
                      <Link
                        to="/patient/memories/$memoryId"
                        params={{ memoryId: source.id }}
                        className="text-lg font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {source.title}
                      </Link>
                    ) : (
                      <span className="text-lg text-foreground">{source.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        {/* An answer in writing is where a conversation most wants to carry on.
            The card gates itself on the family's consent and on voice actually
            being available, so it simply is not here when it cannot work. */}
        <CompanionCallCard question={exchange.question} heading={t("talkAboutThis")} />

        <Button
          variant="outline"
          className="min-h-[3.5rem] w-full rounded-2xl text-lg"
          onClick={() => setExchange(null)}
        >
          {t("askAnother")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-7 pt-2">
      <div>
        <h1 className="font-display text-4xl leading-tight text-foreground">{t("askLife")}</h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          {t("companionIntro")}
        </p>
      </div>

      {data?.can_create_reminder ? (
        <>
          <Button type="button" variant="outline" onClick={() => { setReminderText(question); setReminderOpen(true); }}>
            {t("createAReminder")}
          </Button>
          <NaturalReminderDialog open={reminderOpen} onOpenChange={setReminderOpen} initialText={reminderText} />
        </>
      ) : null}

      <CompanionReminderDraftCard />

      {data?.role === "patient" ? <ReminderRequests patient /> : null}
      {requestReminder.isError ? <p role="alert">{t("requestNotSent")}</p> : null}

      {ask.isPending ? (
        <div
          role="status"
          className="flex items-center gap-3 rounded-3xl border border-border bg-card px-6 py-7 text-xl text-muted-foreground"
        >
          <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
          {t("thinking")}
        </div>
      ) : null}

      {data && !hasRecords ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
          <p className="text-xl text-foreground">{t("nothingWritten")}</p>
          <p className="mt-2 text-lg text-muted-foreground">
            {t("askFamilyAdd")}
          </p>
        </div>
      ) : null}

      {hasRecords && !ask.isPending ? (
        <>
          <div className="grid gap-3">
            {data.prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => submit(prompt)}
                className="min-h-[4.25rem] rounded-2xl border border-border bg-card px-5 py-4 text-left text-xl font-medium leading-snug text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/60"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit(question);
            }}
            className="space-y-3 border-t border-border/70 pt-6"
          >
            <VoiceQuestionInput
              onChange={setQuestion}
              maxLength={300}
              disabled={ask.isPending}
              processing={ask.isPending}
            />

            <div className="space-y-3">
              <label htmlFor="companion-question" className="block text-lg font-medium text-foreground">
                {t("askOwnWords")}
              </label>
              <Input
                id="companion-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={t("exampleQuestion")}
                maxLength={300}
                className="h-14 rounded-2xl text-lg"
              />
              <Button
                type="submit"
                className="min-h-[3.5rem] w-full rounded-2xl text-lg"
                disabled={question.trim().length < 2}
              >
                <Sparkles className="mr-2 h-5 w-5" strokeWidth={1.8} />
                {t("ask")}
              </Button>
            </div>
          </form>
        </>
      ) : null}

      {ask.isError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/[0.06] px-5 py-4"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" strokeWidth={1.8} aria-hidden="true" />
          <p className="text-lg leading-relaxed text-foreground">{t("askError")}</p>
        </div>
      ) : null}
    </div>
  );
}
