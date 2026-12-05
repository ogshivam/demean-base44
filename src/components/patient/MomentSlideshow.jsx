import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { useLanguage } from "@/lib/language";

const ADVANCE_MS = 9000;

/**
 * One memory at a time, at a size that can be seen from across a room. Nothing
 * moves until the person asks it to; "Play" then advances slowly, and any
 * control press stops the timer so the page is never chasing them.
 */
export default function MomentSlideshow({ items, urls }) {
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = items.length;
  const current = items[Math.min(index, total - 1)];

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setIndex((value) => (value + 1) % total), ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [playing, index, total]);

  const step = (direction) => {
    setPlaying(false);
    setIndex((value) => (value + direction + total) % total);
  };

  const url = current.cover_asset_id ? urls[current.cover_asset_id] : null;
  const story = current.body.length > 320 ? `${current.body.slice(0, 317).trimEnd()}…` : current.body;
  const where = [current.place, current.memory_date].filter(Boolean).join(" · ");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-medium text-muted-foreground">
          {index + 1} {t("of")} {total}
        </p>
        <Button
          variant="outline"
          onClick={() => setPlaying((value) => !value)}
          className="min-h-[3rem] rounded-2xl text-base"
          aria-pressed={playing}
        >
          {playing ? (
            <Pause className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Play className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          )}
          {playing ? t("pause") : t("playSlowly")}
        </Button>
      </div>

      <figure className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
        {url ? (
          <Image src={url} alt={current.title} className="aspect-[4/3] w-full object-cover" />
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center bg-accent/[0.08] px-8 text-center">
            <p className="font-display text-2xl leading-snug text-foreground">{current.title}</p>
          </div>
        )}

        <figcaption className="space-y-3 px-6 py-6" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            {current.on_this_day ? (
              <span className="rounded-full bg-warm/25 px-3 py-1 text-sm font-medium text-foreground">
                {t("thisDayYears")}
              </span>
            ) : null}
            {current.pinned ? (
              <span className="rounded-full bg-secondary px-3 py-1 text-sm text-muted-foreground">
                {t("chosenByFamily")}
              </span>
            ) : null}
          </div>
          <h2 className="font-display text-2xl leading-snug text-foreground">{current.title}</h2>
          {story ? <p className="whitespace-pre-line text-lg leading-relaxed text-foreground/90">{story}</p> : null}
          {where ? <p className="text-base text-muted-foreground">{where}</p> : null}
          <Link
            to="/patient/memories/$memoryId"
            params={{ memoryId: current.id }}
            className="inline-flex min-h-[2.75rem] items-center text-lg font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("openMemory")}
          </Link>
        </figcaption>
      </figure>

      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" onClick={() => step(-1)} className="min-h-[3.5rem] rounded-2xl text-lg">
          <ArrowLeft className="mr-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          {t("beforeThis")}
        </Button>
        <Button onClick={() => step(1)} className="min-h-[3.5rem] rounded-2xl text-lg">
          {t("nextMemory")}
          <ArrowRight className="ml-2 h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}