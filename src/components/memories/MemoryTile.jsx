import { Link } from "@tanstack/react-router";
import { Image as ImageIcon } from "lucide-react";
import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

/**
 * One memory as a photograph with a quiet caption. Used by the caregiver
 * library and by the patient's simplified grid, at different scales.
 */
export default function MemoryTile({ memory, url, to, params, large = false }) {
  const { t } = useLanguage();
  return (
    <Link
      to={to}
      params={params}
      className="group block overflow-hidden rounded-2xl border border-border/70 bg-card transition-shadow duration-300 hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
        {url ? (
          <Image
            src={url}
            alt={memory.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
            <ImageIcon className={large ? "h-10 w-10" : "h-6 w-6"} strokeWidth={1.2} />
          </div>
        )}
      </div>
      <div className={cn("px-4", large ? "py-4" : "py-3")}>
        <p className={cn("truncate text-foreground", large ? "text-xl" : "text-sm font-medium")}>{memory.title}</p>
        <p className={cn("truncate text-muted-foreground", large ? "mt-1 text-base" : "mt-0.5 text-xs")}>
          {[memory.place, memory.memory_date].filter(Boolean).join(" · ") || t("noDateYet")}
        </p>
      </div>
    </Link>
  );
}