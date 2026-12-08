import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Loader2, Mic, MicOff, PhoneOff, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import useCompanionCall from "@/hooks/useCompanionCall";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { saveCompanionConversation } from "@/lib/fns/companion-call";
import { useLanguage } from "@/lib/language";

/**
 * The conversation itself. One screen at a time, one large action per screen,
 * and every state written in words as well as colour. Nothing spoken is kept
 * unless the person presses "Keep it" at the end.
 *
 * The audio element lives outside the per-state markup on purpose: it has to
 * stay mounted from the moment the call connects, or the remote voice is lost.
 */
export default function CompanionCallPanel({ patientName, onClose, onSaved, openingQuestion = "" }) {
  const { language, t } = useLanguage();
  const call = useCompanionCall({ openingQuestion });
  const [outcome, setOutcome] = useState(""); // "" | kept | failed

  const keep = useMutation({
    mutationFn: () => saveCompanionConversation({ data: { transcript: call.transcript, language } }),
    onSuccess: () => {
      setOutcome("kept");
      onSaved?.();
    },
    onError: () => setOutcome("failed"),
  });

  const greeting = patientName ? `, ${patientName}` : "";

  const connecting = (
    <div className="space-y-5 py-4" role="status">
      <div className="flex items-center gap-3 text-lg text-muted-foreground">
        <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
        {t("connecting")}
      </div>
      <p className="text-lg leading-relaxed text-muted-foreground">
        {COMPANION_NAME} {t("willSayHello")}
      </p>
    </div>
  );

  const live = (
    <div className="space-y-6 py-2">
      <div className="rounded-3xl border border-accent/40 bg-accent/[0.06] px-5 py-6" aria-live="polite">
        <p className="text-xl leading-relaxed text-foreground">
          {call.captions.ada || `${COMPANION_NAME} ${t("listening")}`}
        </p>
        {call.captions.you ? (
          <p className="mt-3 border-t border-border/60 pt-3 text-base leading-relaxed text-muted-foreground">
            {t("youSaid")} {call.captions.you}
          </p>
        ) : null}
      </div>

      {call.needsAudioTap ? (
        <Button onClick={call.resumeAudio} className="min-h-[3.5rem] w-full rounded-2xl text-lg">
          {t("turnSoundOn")}
        </Button>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" onClick={call.toggleMute} className="min-h-[3.5rem] rounded-2xl text-lg">
          {call.muted ? (
            <MicOff className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Mic className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          )}
          {t(call.muted ? "micOn" : "micMute")}
        </Button>
        <Button variant="secondary" onClick={call.hangUp} className="min-h-[3.5rem] rounded-2xl text-lg">
          <PhoneOff className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          {t("finish")}
        </Button>
      </div>

      <p className="text-base leading-relaxed text-muted-foreground">
        {COMPANION_NAME} {t("aiHelper")}
      </p>
    </div>
  );

  const nothingToKeep = call.transcript.trim().length < 6;

  const finished =
    outcome === "kept" ? (
      <div className="space-y-6 py-4" role="status">
        <p className="text-xl leading-relaxed text-foreground">
          {t("keptFamily")}
        </p>
        <Button onClick={onClose} className="min-h-[3.5rem] w-full rounded-2xl text-lg">
          {t("close")}
        </Button>
      </div>
    ) : (
      <div className="space-y-6 py-4">
        {call.status === "error" ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/[0.06] px-5 py-4"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" strokeWidth={1.8} aria-hidden="true" />
            <p className="text-lg leading-relaxed text-foreground">{call.error}</p>
          </div>
        ) : (
          <p className="text-xl leading-relaxed text-foreground">
            {t("thankTalking")}{greeting}. {t("goodMinutes")}
          </p>
        )}

        {nothingToKeep ? null : (
          <div className="space-y-3">
            <p className="text-lg font-medium text-foreground">{t("keepConversation")}</p>
            <p className="text-base leading-relaxed text-muted-foreground">
              {t("keepExplanation")}
            </p>
            <Button
              onClick={() => keep.mutate()}
              disabled={keep.isPending}
              className="min-h-[3.75rem] w-full rounded-2xl text-lg"
            >
              {keep.isPending ? (
                <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              )}
              {t("keepIt")}
            </Button>
            {outcome === "failed" ? (
              <p role="alert" className="text-base text-destructive">
                {t("saveError")}
              </p>
            ) : null}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {call.status === "error" ? (
            <Button variant="outline" onClick={call.connect} className="min-h-[3.5rem] rounded-2xl text-lg">
              {t("retry")}
            </Button>
          ) : null}
          <Button variant="outline" onClick={onClose} className="min-h-[3.5rem] rounded-2xl text-lg">
            {t(nothingToKeep ? "close" : "dontKeep")}
          </Button>
        </div>

        {call.status === "error" ? (
          <Link
            to="/patient/companion"
            className="block text-center text-lg font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("askWriting")}
          </Link>
        ) : null}
      </div>
    );

  const idle = (
    <div className="space-y-6 py-4">
      <div>
        <h3 className="font-display text-2xl leading-snug text-foreground">
          {t("talkWith")} {COMPANION_NAME}
          {greeting}
        </h3>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          {t("talkOutLoud")} {COMPANION_NAME} {t("voiceKnowledge")}
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-secondary/50 px-5 py-4">
        <p className="text-base leading-relaxed text-foreground/80">
          {COMPANION_NAME} {t("micConsent")}
        </p>
      </div>

      {call.error ? (
        <p role="alert" className="text-base text-destructive">
          {call.error}
        </p>
      ) : null}

      <div className="space-y-3">
        <Button onClick={call.connect} className="min-h-[4rem] w-full rounded-2xl text-xl">
          <Mic className="mr-2 h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          {t("startTalking")}
        </Button>
        <Button variant="ghost" onClick={onClose} className="min-h-[3rem] w-full rounded-2xl text-lg">
          {t("notNow")}
        </Button>
      </div>
    </div>
  );

  const body =
    call.status === "connecting"
      ? connecting
      : call.status === "live"
        ? live
        : call.status === "ended" || call.status === "error"
          ? finished
          : idle;

  return (
    <>
      {/* Mounted for the whole conversation: the remote voice plays through it. */}
      <audio ref={call.audioRef} autoPlay playsInline aria-hidden="true" className="hidden" />
      {body}
    </>
  );
}
