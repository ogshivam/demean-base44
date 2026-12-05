import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Loader2, Mic, MicOff, PhoneOff, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import useCompanionCall from "@/hooks/useCompanionCall";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { saveCompanionConversation } from "@/lib/fns/companion-call";

/**
 * The conversation itself. One screen at a time, one large action per screen,
 * and every state written in words as well as colour. Nothing spoken is kept
 * unless the person presses "Keep it" at the end.
 *
 * The audio element lives outside the per-state markup on purpose: it has to
 * stay mounted from the moment the call connects, or the remote voice is lost.
 */
export default function CompanionCallPanel({ patientName, onClose, onSaved }) {
  const call = useCompanionCall();
  const [outcome, setOutcome] = useState(""); // "" | kept | failed

  const keep = useMutation({
    mutationFn: () => saveCompanionConversation({ data: { transcript: call.transcript } }),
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
        Connecting…
      </div>
      <p className="text-lg leading-relaxed text-muted-foreground">
        {COMPANION_NAME} will say hello in a moment.
      </p>
    </div>
  );

  const live = (
    <div className="space-y-6 py-2">
      <div className="rounded-3xl border border-accent/40 bg-accent/[0.06] px-5 py-6" aria-live="polite">
        <p className="text-xl leading-relaxed text-foreground">
          {call.captions.ada || `${COMPANION_NAME} is listening…`}
        </p>
        {call.captions.you ? (
          <p className="mt-3 border-t border-border/60 pt-3 text-base leading-relaxed text-muted-foreground">
            You said: {call.captions.you}
          </p>
        ) : null}
      </div>

      {call.needsAudioTap ? (
        <Button onClick={call.resumeAudio} className="min-h-[3.5rem] w-full rounded-2xl text-lg">
          Turn on the sound
        </Button>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" onClick={call.toggleMute} className="min-h-[3.5rem] rounded-2xl text-lg">
          {call.muted ? (
            <MicOff className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Mic className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          )}
          {call.muted ? "Turn my microphone on" : "Mute my microphone"}
        </Button>
        <Button variant="secondary" onClick={call.hangUp} className="min-h-[3.5rem] rounded-2xl text-lg">
          <PhoneOff className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          Finish
        </Button>
      </div>

      <p className="text-base leading-relaxed text-muted-foreground">
        {COMPANION_NAME} is an AI helper, not a person. You can stop at any time.
      </p>
    </div>
  );

  const nothingToKeep = call.transcript.trim().length < 6;

  const finished =
    outcome === "kept" ? (
      <div className="space-y-6 py-4" role="status">
        <p className="text-xl leading-relaxed text-foreground">
          Kept. Your family can read it when they look at your day.
        </p>
        <Button onClick={onClose} className="min-h-[3.5rem] w-full rounded-2xl text-lg">
          Close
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
            Thank you for talking{greeting}. That was a good few minutes.
          </p>
        )}

        {nothingToKeep ? null : (
          <div className="space-y-3">
            <p className="text-lg font-medium text-foreground">Would you like to keep what we talked about?</p>
            <p className="text-base leading-relaxed text-muted-foreground">
              Nothing is kept unless you choose. Only your family in this care space can read it.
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
              Keep it
            </Button>
            {outcome === "failed" ? (
              <p role="alert" className="text-base text-destructive">
                That didn't save. Please try again.
              </p>
            ) : null}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {call.status === "error" ? (
            <Button variant="outline" onClick={call.connect} className="min-h-[3.5rem] rounded-2xl text-lg">
              Try again
            </Button>
          ) : null}
          <Button variant="outline" onClick={onClose} className="min-h-[3.5rem] rounded-2xl text-lg">
            {nothingToKeep ? "Close" : "Don't keep it"}
          </Button>
        </div>

        {call.status === "error" ? (
          <Link
            to="/patient/companion"
            className="block text-center text-lg font-medium text-primary underline-offset-4 hover:underline"
          >
            Ask in writing instead
          </Link>
        ) : null}
      </div>
    );

  const idle = (
    <div className="space-y-6 py-4">
      <div>
        <h3 className="font-display text-2xl leading-snug text-foreground">
          Talk with {COMPANION_NAME}
          {greeting}
        </h3>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          Out loud, for as long as you like. {COMPANION_NAME} only knows what your family has written down.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-secondary/50 px-5 py-4">
        <p className="text-base leading-relaxed text-foreground/80">
          {COMPANION_NAME} will ask to use your microphone. Nothing is recorded, and nothing is kept unless you
          choose to keep it at the end.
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
          Start talking
        </Button>
        <Button variant="ghost" onClick={onClose} className="min-h-[3rem] w-full rounded-2xl text-lg">
          Not now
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