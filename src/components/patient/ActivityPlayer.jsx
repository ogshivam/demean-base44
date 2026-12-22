import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, HandHelping, Lightbulb, Loader2, Mic, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useMediaUrls } from "@/lib/useMediaUrls";
import { useLanguage } from "@/lib/language";
import { speechLanguageTag } from "@/lib/languages";
import {
  HINTS,
  OBJECT_DESCRIPTION_PROMPTS,
  getActivityType,
  getStoryRecallPrompt,
  matchingSetFor,
  objectSetFor,
  promptsFor,
} from "@/lib/activities";
import {
  addActivityResponse,
  finishActivitySession,
  getActivityPhotoSet,
  getActivityRoutine,
  recordActivityHint,
  startActivitySession,
} from "@/lib/fns/activities";

const RESPONSE_MAX = 400;

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** The small bar every activity shares: a hint, and a stop that is always honoured. */
function PlayerChrome({ t, onHint, hintText, onStop, children }) {
  const [showHint, setShowHint] = useState(false);
  return (
    <section className="space-y-5">
      {children}
      {showHint ? (
        <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-base leading-relaxed text-foreground">{hintText}</p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          className="min-h-[3rem] rounded-2xl text-base"
          onClick={() => {
            setShowHint(true);
            onHint?.();
          }}
        >
          <Lightbulb className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          {t("activityHint")}
        </Button>
        <Button variant="ghost" className="min-h-[3rem] rounded-2xl text-base text-muted-foreground" onClick={onStop}>
          <X className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          {t("activityStop")}
        </Button>
      </div>
    </section>
  );
}

function VoiceOrTypeResponse({ t, language, onSubmit, submitting, prompt }) {
  const [text, setText] = useState("");
  const speech = useSpeechRecognition({
    language: speechLanguageTag(language),
    onTranscript: (heard) => setText((prev) => [prev, heard].filter(Boolean).join(" ").trim().slice(0, RESPONSE_MAX)),
  });

  return (
    <div className="space-y-3">
      <p className="font-display text-2xl leading-snug text-foreground">{prompt}</p>
      <Button
        className="min-h-[3.5rem] w-full rounded-2xl text-lg font-semibold"
        onClick={() => (speech.listening ? speech.stop() : speech.start())}
        aria-pressed={speech.listening}
      >
        {speech.listening ? <Square className="mr-2 h-5 w-5" strokeWidth={2} aria-hidden="true" /> : <Mic className="mr-2 h-5 w-5" strokeWidth={2} aria-hidden="true" />}
        {speech.listening ? t("activityListening") : t("activityTapToSpeak")}
      </Button>
      {speech.interimText ? <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-base text-foreground">{speech.interimText}</p> : null}
      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value.slice(0, RESPONSE_MAX))}
        rows={3}
        maxLength={RESPONSE_MAX}
        placeholder={t("activityOrType")}
        className="text-lg leading-relaxed"
      />
      <Button
        className="min-h-[3rem] w-full rounded-2xl text-base font-semibold"
        disabled={!text.trim() || submitting}
        onClick={() => {
          onSubmit(text.trim());
          setText("");
        }}
      >
        {submitting ? <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
        {t("activitySaveThis")}
      </Button>
    </div>
  );
}

/** Tap two cards that belong together — touch only, no score kept. */
function MatchingGame({ t, difficulty, onAllMatched }) {
  const pairs = useMemo(() => matchingSetFor(difficulty), [difficulty]);
  const cards = useMemo(
    () => shuffled(pairs.flatMap(([a, b], index) => [{ id: `${index}a`, pair: index, label: a }, { id: `${index}b`, pair: index, label: b }])),
    [pairs],
  );
  const [matched, setMatched] = useState(new Set());
  const [selected, setSelected] = useState(null);
  const [missPair, setMissPair] = useState(null);

  const tap = (card) => {
    if (matched.has(card.pair) || card.id === selected?.id) return;
    if (!selected) {
      setSelected(card);
      return;
    }
    if (selected.pair === card.pair) {
      const next = new Set(matched).add(card.pair);
      setMatched(next);
      setSelected(null);
      if (next.size === pairs.length) onAllMatched?.();
    } else {
      setMissPair([selected.id, card.id]);
      setTimeout(() => setMissPair(null), 500);
      setSelected(null);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {cards.map((card) => {
        const isMatched = matched.has(card.pair);
        const isSelected = selected?.id === card.id;
        const isMiss = missPair?.includes(card.id);
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => tap(card)}
            disabled={isMatched}
            aria-pressed={isSelected}
            className={`flex min-h-[4.5rem] items-center justify-center rounded-2xl border-2 px-3 text-center text-lg font-semibold leading-snug transition-colors ${
              isMatched
                ? "border-success/40 bg-success/[0.08] text-success"
                : isMiss
                  ? "border-destructive/40 bg-destructive/[0.06] text-foreground"
                  : isSelected
                    ? "border-primary bg-primary/[0.08] text-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary/40"
            }`}
          >
            {card.label}
          </button>
        );
      })}
      {matched.size === pairs.length ? (
        <p className="col-span-full flex items-center justify-center gap-2 py-2 text-lg font-semibold text-success">
          <Check className="h-5 w-5" aria-hidden="true" /> {t("activityAllMatched")}
        </p>
      ) : null}
    </div>
  );
}

/** Tap the steps back into the order they usually happen in — nothing is marked right or wrong. */
function SequencingGame({ t, routine }) {
  const order = useMemo(() => shuffled(routine.steps.map((label, index) => ({ id: index, label }))), [routine]);
  const [chosen, setChosen] = useState([]);
  const remaining = order.filter((item) => !chosen.some((picked) => picked.id === item.id));

  return (
    <div className="space-y-4">
      <p className="font-display text-xl leading-snug text-foreground">{routine.name}</p>
      <ol className="space-y-2">
        {chosen.map((item, position) => (
          <li key={item.id} className="rounded-2xl border border-primary/30 bg-primary/[0.05] px-4 py-3 text-lg text-foreground">
            {position + 1}. {item.label}
          </li>
        ))}
      </ol>
      <div className="grid gap-2">
        {remaining.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setChosen((prev) => [...prev, item])}
            className="min-h-[3.5rem] rounded-2xl border border-border bg-card px-4 text-left text-lg text-foreground hover:bg-secondary/40"
          >
            {item.label}
          </button>
        ))}
      </div>
      {remaining.length === 0 ? (
        <p className="flex items-center gap-2 py-1 text-lg font-semibold text-success">
          <Check className="h-5 w-5" aria-hidden="true" /> {t("activityAllInOrder")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Plays any of the five activity types. Starts a session on mount (consent
 * permitting), records hints and responses as they happen, and finishes the
 * session on completion or on Stop — which is always available and never a
 * failure.
 */
export default function ActivityPlayer({ activityKey, difficulty }) {
  const { t, language } = useLanguage();
  const activity = getActivityType(activityKey);
  const [sessionId, setSessionId] = useState(null);
  const [startError, setStartError] = useState(null);
  const [ended, setEnded] = useState(null);
  const [assistanceAsked, setAssistanceAsked] = useState(false);
  const startedRef = useRef(false);

  const responseMode = activity?.responseModes?.includes("voice") ? "mixed" : "touch";

  const start = useMutation({
    mutationFn: () => startActivitySession({ data: { activity_key: activityKey, difficulty, response_mode: responseMode } }),
    onSuccess: (result) => setSessionId(result.id),
    onError: (error) => setStartError(error?.message || t("activityCouldNotStart")),
  });

  useEffect(() => {
    if (startedRef.current || !activity) return;
    startedRef.current = true;
    start.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity]);

  const hint = useMutation({ mutationFn: () => recordActivityHint({ data: { session_id: sessionId } }) });
  const respond = useMutation({ mutationFn: (response) => addActivityResponse({ data: { session_id: sessionId, response } }) });
  // Reaching an end (finished, or Stop) only changes what this screen shows.
  // The one write to the server happens once, below, when the person has
  // answered the "how much help" question — so a game that completes itself
  // (matching, sequencing) never writes the session twice.
  const finish = useMutation({
    mutationFn: ({ outcome, assistance_given }) =>
      finishActivitySession({ data: { session_id: sessionId, outcome, assistance_given: assistance_given || "none" } }),
  });
  const reachEnd = (outcome) => setEnded(outcome);

  const photoSet = useQuery({
    queryKey: ["activity-photos"],
    queryFn: () => getActivityPhotoSet(),
    enabled: activityKey === "photo_discussion",
  });
  const routineSet = useQuery({
    queryKey: ["activity-routine"],
    queryFn: () => getActivityRoutine(),
    enabled: activityKey === "routine_sequencing",
  });
  const photo = useMemo(() => {
    const items = photoSet.data?.items || [];
    return items.length ? items[Math.floor(Math.random() * items.length)] : null;
  }, [photoSet.data]);
  const photoUrls = useMediaUrls(photo ? [photo.cover_asset_id] : []);
  const objects = useMemo(() => objectSetFor(difficulty), [difficulty]);
  const object = useMemo(() => objects[Math.floor(Math.random() * objects.length)], [objects]);
  const prompts = useMemo(() => promptsFor(difficulty), [difficulty]);

  if (!activity) {
    return (
      <EmptyLine t={t} body={t("activityNotFound")} />
    );
  }

  if (startError) {
    return (
      <section className="space-y-4 rounded-3xl border border-border bg-card px-6 py-8 text-center">
        <p className="font-display text-2xl text-foreground">{t("activityCouldNotStart")}</p>
        <p className="text-lg leading-relaxed text-muted-foreground">{startError}</p>
        <Button asChild variant="outline" className="min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/activities">{t("activityBackToActivities")}</Link>
        </Button>
      </section>
    );
  }

  if (!sessionId || start.isPending) {
    return <Skeleton className="h-64 rounded-3xl" />;
  }

  if (ended === "completed" || ended === "stopped") {
    if (!assistanceAsked) {
      return (
        <section className="space-y-5 rounded-3xl border border-border bg-card px-6 py-8 text-center">
          <p className="flex items-center justify-center gap-2 font-display text-2xl text-foreground">
            <Check className="h-6 w-6 text-success" aria-hidden="true" />
            {ended === "completed" ? t("activityWellDone") : t("activityThatIsFine")}
          </p>
          <p className="text-lg leading-relaxed text-muted-foreground">{t("activityHowMuchHelp")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {[
              ["none", t("activityHelpNone")],
              ["prompted", t("activityHelpPrompted")],
              ["guided", t("activityHelpGuided")],
              ["full", t("activityHelpFull")],
            ].map(([value, label]) => (
              <Button
                key={value}
                variant="outline"
                className="min-h-[3rem] rounded-2xl text-base"
                onClick={() => {
                  finish.mutate({ outcome: ended, assistance_given: value });
                  setAssistanceAsked(true);
                }}
              >
                <HandHelping className="mr-2 h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                {label}
              </Button>
            ))}
          </div>
        </section>
      );
    }
    return (
      <section className="space-y-4 rounded-3xl border border-success/30 bg-success/[0.06] px-6 py-8 text-center">
        <p className="font-display text-2xl text-foreground">{t("activityThankYou")}</p>
        <Button asChild className="min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/activities">{t("activityBackToActivities")}</Link>
        </Button>
      </section>
    );
  }

  const stop = () => reachEnd("stopped");
  const hintText = (HINTS[activityKey] || [])[0] || "";

  if (activityKey === "photo_discussion") {
    if (photoSet.isLoading) return <Skeleton className="h-80 rounded-3xl" />;
    if (!photo) {
      return <EmptyLine t={t} body={t("activityNoPhotos")} onBack={stop} />;
    }
    return (
      <PlayerChrome t={t} hintText={hintText} onHint={() => hint.mutate()} onStop={stop}>
        {photoUrls[photo.cover_asset_id] ? (
          <img
            src={photoUrls[photo.cover_asset_id]}
            alt={photo.title || ""}
            className="aspect-[4/3] w-full rounded-3xl object-cover"
          />
        ) : (
          <Skeleton className="aspect-[4/3] w-full rounded-3xl" />
        )}
        <VoiceOrTypeResponse
          t={t}
          language={language}
          prompt={prompts[0]}
          submitting={respond.isPending}
          onSubmit={(text) => respond.mutate(text)}
        />
      </PlayerChrome>
    );
  }

  if (activityKey === "object_description") {
    return (
      <PlayerChrome t={t} hintText={hintText} onHint={() => hint.mutate()} onStop={stop}>
        <p className="font-display text-2xl text-foreground">{object.name}</p>
        <VoiceOrTypeResponse
          t={t}
          language={language}
          prompt={OBJECT_DESCRIPTION_PROMPTS[0]}
          submitting={respond.isPending}
          onSubmit={(text) => respond.mutate(text)}
        />
        <Button className="min-h-[3rem] w-full rounded-2xl text-base font-semibold" onClick={() => reachEnd("completed")}>
          {t("activityDoneWithThis")}
        </Button>
      </PlayerChrome>
    );
  }

  if (activityKey === "story_recall") {
    return (
      <PlayerChrome t={t} hintText={hintText} onHint={() => hint.mutate()} onStop={stop}>
        <p className="font-display text-2xl leading-snug text-foreground">{t("activityGoTalkToAda")}</p>
        <p className="text-lg leading-relaxed text-muted-foreground">{t("activityAdaWillAsk")}</p>
        <Button asChild className="min-h-[3.5rem] w-full rounded-2xl text-lg font-semibold">
          <Link to="/patient/companion">{t("activityOpenCompanion")}</Link>
        </Button>
        <Button className="min-h-[3rem] w-full rounded-2xl text-base font-semibold" onClick={() => reachEnd("completed")}>
          {t("activityDoneWithThis")}
        </Button>
      </PlayerChrome>
    );
  }

  if (activityKey === "routine_sequencing") {
    if (routineSet.isLoading) return <Skeleton className="h-64 rounded-3xl" />;
    if (!routineSet.data?.routine) return <EmptyLine t={t} body={t("activityNoRoutine")} onBack={stop} />;
    return (
      <PlayerChrome t={t} hintText={hintText} onHint={() => hint.mutate()} onStop={stop}>
        <SequencingGame t={t} routine={routineSet.data.routine} />
        <Button className="min-h-[3rem] w-full rounded-2xl text-base font-semibold" onClick={() => reachEnd("completed")}>
          {t("activityDoneWithThis")}
        </Button>
      </PlayerChrome>
    );
  }

  return (
    <PlayerChrome t={t} hintText={hintText} onHint={() => hint.mutate()} onStop={stop}>
      <MatchingGame t={t} difficulty={difficulty} onAllMatched={() => reachEnd("completed")} />
    </PlayerChrome>
  );
}

function EmptyLine({ t, body, onBack }) {
  return (
    <section className="space-y-4 rounded-3xl border border-dashed border-border bg-card/40 px-6 py-10 text-center">
      <p className="text-lg leading-relaxed text-muted-foreground">{body}</p>
      {onBack ? (
        <Button variant="outline" className="min-h-[3rem] rounded-2xl text-base" onClick={onBack}>
          {t("activityStop")}
        </Button>
      ) : (
        <Button asChild variant="outline" className="min-h-[3rem] rounded-2xl text-base">
          <Link to="/patient/activities">{t("activityBackToActivities")}</Link>
        </Button>
      )}
    </section>
  );
}
