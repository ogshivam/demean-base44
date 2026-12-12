import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Pause, Play, RotateCcw, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { narrateMemory } from "@/lib/fns/narration";
import { useLanguage } from "@/lib/language";
import { speechLanguageTag } from "@/lib/languages";

const SPEEDS = [0.8, 1, 1.2];

/**
 * "Listen to this memory" — the title and the written body only, never tags,
 * notes or anything unapproved. If the app's speech service is unavailable the
 * device's own voice reads it, and if neither exists the words stay on screen.
 */
export default function MemoryNarrator({ memoryId, title }) {
  const { t, language } = useLanguage();
  const audioRef = useRef(null);
  const [url, setUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [spoken, setSpoken] = useState("");
  const [message, setMessage] = useState("");
  const [showWords, setShowWords] = useState(false);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
  }, []);

  const speakOnDevice = (script) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      setMessage(t("deviceCannotReadAloud"));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(script);
    // Without a language the device picks its default voice, which reads
    // Devanagari aloud as though it were English - unintelligible, and
    // distressing rather than merely wrong.
    utterance.lang = speechLanguageTag(language);
    utterance.rate = rate;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);
    synth.cancel();
    synth.speak(utterance);
    setPlaying(true);
    setMessage("");
  };

  const load = useMutation({
    mutationFn: () => narrateMemory({ data: { memory_id: memoryId } }),
    onSuccess: (result) => {
      setSpoken(result.script);
      setMessage("");
      if (result.url) {
        setUrl(result.url);
        setPlaying(true);
        setTimeout(() => audioRef.current?.play().catch(() => setPlaying(false)), 0);
      } else {
        speakOnDevice(result.script);
      }
    },
    // Never the server's own words here: they are English, and this is a
    // screen a Hindi or Marathi speaker reads about their own life.
    onError: () => setMessage(t("memoryCouldNotBeReadAloud")),
  });

  const start = () => {
    if (url) {
      audioRef.current?.play().then(() => setPlaying(true)).catch(() => {
        setPlaying(false);
        setMessage(t("pressPlayOnceMore"));
      });
      return;
    }
    load.mutate();
  };

  const toggle = () => {
    if (url) {
      if (playing) {
        audioRef.current?.pause();
        setPlaying(false);
      } else {
        audioRef.current?.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      }
      return;
    }
    if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    if (spoken) speakOnDevice(spoken);
  };

  const stop = () => {
    if (url) {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setPlaying(false);
  };

  const changeRate = (value) => {
    setRate(value);
    if (audioRef.current) audioRef.current.playbackRate = value;
  };

  const busy = load.isPending;

  return (
    <section className="rounded-3xl border border-accent/25 bg-accent/[0.04] px-5 py-5">
      <p className="text-lg font-semibold text-foreground">{t("listenToThisMemory")}</p>
      <p className="mt-1 text-base leading-relaxed text-muted-foreground">
        {t("narratorScope")}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          className="min-h-[3.5rem] flex-1 rounded-2xl text-lg font-semibold"
          onClick={url || spoken ? toggle : start}
          disabled={busy}
        >
          {busy ? (
            <Loader2 className="mr-2 h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
          ) : playing ? (
            <Pause className="mr-2 h-5 w-5" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Volume2 className="mr-2 h-5 w-5" strokeWidth={2} aria-hidden="true" />
          )}
          {busy ? t("gettingItReady") : playing ? t("pause") : url || spoken ? t("play") : t("listen")}
        </Button>
        {url || spoken ? (
          <>
            <Button variant="outline" className="min-h-[3.5rem] rounded-2xl text-base" onClick={start} aria-label={t("startAgain")}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("again")}
            </Button>
            <Button variant="outline" className="min-h-[3.5rem] rounded-2xl text-base" onClick={stop}>
              <Square className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("stop")}
            </Button>
          </>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{t("speed")}</span>
        {SPEEDS.map((value) => (
          <Button
            key={value}
            variant={rate === value ? "default" : "outline"}
            size="sm"
            className="min-h-[2.75rem] rounded-full px-4 text-sm"
            aria-pressed={rate === value}
            onClick={() => changeRate(value)}
          >
            {value === 1 ? t("normalSpeed") : `${value}×`}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="min-h-[2.75rem] rounded-full text-sm"
          aria-expanded={showWords}
          onClick={() => setShowWords((current) => !current)}
        >
          {showWords ? t("hideTheWords") : t("showTheWords")}
        </Button>
      </div>

      {url ? (
        <audio
          ref={audioRef}
          src={url}
          className="sr-only"
          onEnded={() => setPlaying(false)}
          onError={() => {
            setUrl("");
            setMessage(t("recordingCouldNotBePlayed"));
          }}
        />
      ) : null}

      {showWords && spoken ? (
        <p className="mt-4 whitespace-pre-line rounded-2xl bg-card px-4 py-3 text-base leading-relaxed text-foreground">
          {spoken}
        </p>
      ) : null}

      {message ? (
        <p role="status" className="mt-3 text-base leading-relaxed text-muted-foreground">
          {message}
        </p>
      ) : null}

      <span className="sr-only">{title}</span>
    </section>
  );
}
