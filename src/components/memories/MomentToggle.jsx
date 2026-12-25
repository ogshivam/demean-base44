import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pin, Sparkles, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { setMomentPreference } from "@/lib/fns/moments";
import { useLanguage } from "@/lib/language";

const MODES = [
  { value: "auto", label: "inTheRotation", hint: "appearsInMomentsLikeEveryOther", icon: Sparkles },
  { value: "pinned", label: "pinToTheTop", hint: "alwaysTheFirstThingMomentsShows", icon: Pin },
  { value: "excluded", label: "keepOut", hint: "neverShownInMomentsEverythingElse", icon: EyeOff },
];

/**
 * Three clear choices, no hidden switch. A caregiver can pin a memory to the
 * front of the patient's slideshow or keep one out of it, without touching the
 * memory itself.
 */
export default function MomentToggle({ memoryId, pinned, excluded }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const current = excluded ? "excluded" : pinned ? "pinned" : "auto";

  const save = useMutation({
    mutationFn: (mode) => setMomentPreference({ data: { memory_id: memoryId, mode } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["moments"] });
      await queryClient.invalidateQueries({ queryKey: ["memory", memoryId] });
      toast.success(t("momentsUpdated"));
    },
    onError: (error) => toast.error(error?.message || t("saveError")),
  });

  return (
    <section className="space-y-3 border-t border-border/70 pt-5">
      <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("inTheirMoments")}</h2>
      <div className="grid gap-2" role="group" aria-label={t("howThisMemoryAppearsInMoments")}>
        {MODES.map((mode) => {
          const active = current === mode.value;
          return (
            <button
              key={mode.value}
              type="button"
              onClick={() => save.mutate(mode.value)}
              disabled={save.isPending}
              aria-pressed={active}
              className={cn(
                "flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-colors disabled:opacity-60",
                active
                  ? "border-accent/60 bg-accent/[0.07]"
                  : "border-border bg-card hover:border-accent/40 hover:bg-secondary/40",
              )}
            >
              <mode.icon
                className={cn("mt-0.5 h-4 w-4 shrink-0", active ? "text-accent" : "text-muted-foreground")}
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className={cn("block text-sm", active ? "font-semibold text-foreground" : "text-foreground")}>
                  {t(mode.label)}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{t(mode.hint)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}