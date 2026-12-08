import { Image } from "@/components/ui/image";
import { CalendarHeart, Quote } from "lucide-react";
import { useLanguage } from "@/lib/language";

const HERO_IMAGE =
  "https://media.base44.com/images/public/6b104c8e416feec32be711f7/d8644dc470c51b28405d5201fc7ea8e2_generated_image.png";

/**
 * The right-hand composition of the welcome page: a photograph treated as an
 * heirloom print, with a small "Today" strip resting over its corner.
 */
export default function WelcomeHero() {
  const { t } = useLanguage();
  return (
    <div className="relative [perspective:1200px]">
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-accent/15 via-transparent to-primary/10 blur-2xl" />
      <figure className="relative overflow-hidden rounded-[2rem] border border-border/70 bg-card shadow-lift motion-safe:transition-transform motion-safe:duration-500 lg:[transform:rotateY(-7deg)_rotateX(3deg)] lg:hover:[transform:rotateY(0deg)_rotateX(0deg)]">
        <Image
          src={HERO_IMAGE}
          alt="An open family photo album on a linen-covered table in morning light"
          className="aspect-[4/5] w-full sm:aspect-[5/6]"
        />
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent px-6 pb-6 pt-16 text-[13px] font-medium text-white/95">
          {t("familyStoriesKeptCloseForThe")}
        </figcaption>
      </figure>

      <div className="absolute -bottom-8 -left-4 w-[15rem] rounded-2xl border border-border/80 bg-card/95 p-4 shadow-soft backdrop-blur sm:-left-10">
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Today</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CalendarHeart className="h-4 w-4" strokeWidth={1.6} />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-medium text-foreground">{t("morningChai")}</p>
            <p className="text-xs text-muted-foreground">8:00 — a familiar start</p>
          </div>
        </div>
        <div className="mt-3 flex items-start gap-2 border-t border-border/70 pt-3 text-xs leading-relaxed text-muted-foreground">
          <Quote className="mt-0.5 h-3 w-3 shrink-0 text-accent" strokeWidth={2} />
          <span>“Do you remember our family gathering?”</span>
        </div>
      </div>
    </div>
  );
}
