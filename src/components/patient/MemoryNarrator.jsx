import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Pause, Play, RotateCcw, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { narrateMemory } from "@/lib/fns/narration";
import { useLanguage } from "@/lib/language";
import { patientText } from "@/lib/patient-copy";

const SPEEDS = [0.8, 1, 1.2];

/**
 * "Listen to this memory" — the title and the written body only, never tags,
 * notes or anything unapproved. If the app's speech service is unavailable the
 * device's own voice reads it, and if neither exists the words stay on screen.
 */
export default function MemoryNarrator({ memoryId, title }) {
  const { language } = useLanguage();
  const tr = (text) => patientText(language, text);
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
      setMessage(tr("This device cannot read aloud. The words are below, and a family member can read them to you."));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(script);
    utterance.lang = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" }[language] || "en-IN";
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
    onError: () => setMessage(tr("This memory could not be read aloud just now.")),
  });

  const start = () => {
    if (url) {
      audioRef.current?.play().then(() => setPlaying(true)).catch(() => {
        setPlaying(false);
        setMessage(tr("Press play once more to hear it."));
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
      <p className="text-lg font-semibold text-foreground">{tr("Listen to this memory")}</p>
      <p className="mt-1 text-base leading-relaxed text-muted-foreground">
        {tr("Only the title and the words written here are read aloud.")}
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
          {tr(busy ? "Getting it ready" : playing ? "Pause" : url || spoken ? "Play" : "Listen")}
        </Button>
        {url || spoken ? (
          <>
            <Button variant="outline" className="min-h-[3.5rem] rounded-2xl text-base" onClick={start} aria-label={tr("Start again")}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              {tr("Again")}
            </Button>
            <Button variant="outline" className="min-h-[3.5rem] rounded-2xl text-base" onClick={stop} aria-label={tr("Stop")}>
              <Square className="mr-2 h-4 w-4" aria-hidden="true" />
              {tr("Stop")}
            </Button>
          </>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{tr("Speed")}</span>
        {SPEEDS.map((value) => (
          <Button
            key={value}
            variant={rate === value ? "default" : "outline"}
            size="sm"
            className="min-h-[2.75rem] rounded-full px-4 text-sm"
            aria-pressed={rate === value}
            onClick={() => changeRate(value)}
          >
            {value === 1 ? tr("Normal") : `${value}×`}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="min-h-[2.75rem] rounded-full text-sm"
          aria-expanded={showWords}
          onClick={() => setShowWords((current) => !current)}
        >
          {tr(showWords ? "Hide the words" : "Show the words")}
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
            setMessage(tr("The recording could not be played. The device voice can read it instead."));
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
