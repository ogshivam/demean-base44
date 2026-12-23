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
        {/* A 4:5 print is half a phone screen tall before the caption is even
            drawn. Shorter on a phone, tall again once it sits beside the
            headline rather than under it. */}
        <Image
          src={HERO_IMAGE}
          alt={t("anOpenFamilyPhotoAlbum")}
          className="aspect-[4/3] w-full sm:aspect-[16/10] lg:aspect-[5/6]"
        />
        {/* The caption only has to share the corner with the Today card once
            that card is pinned over the figure, which is from `sm` up. */}
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent px-5 pb-5 pt-12 text-[13px] font-medium text-white/95 sm:max-w-[62%] sm:px-6 sm:pb-6 sm:pt-16">
          {t("familyStoriesKeptCloseForThe")}
        </figcaption>
      </figure>

      {/* In normal flow under the print on a phone: pinned to its corner it
          either overhung the screen edge or sat on top of the caption. */}
      <div className="relative mt-4 w-full rounded-2xl border border-border/80 bg-card/95 p-4 shadow-soft backdrop-blur sm:absolute sm:-bottom-8 sm:-right-4 sm:mt-0 sm:w-[15rem] lg:-right-10">
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{t("today")}</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CalendarHeart className="h-4 w-4" strokeWidth={1.6} />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-medium text-foreground">{t("morningChai")}</p>
            <p className="text-xs text-muted-foreground">{t("aFamiliarStart")}</p>
          </div>
        </div>
        <div className="mt-3 flex items-start gap-2 border-t border-border/70 pt-3 text-xs leading-relaxed text-muted-foreground">
          <Quote className="mt-0.5 h-3 w-3 shrink-0 text-accent" strokeWidth={2} />
          <span>{t("doYouRememberOurFamilyGathering")}</span>
        </div>
      </div>
    </div>
  );
}
