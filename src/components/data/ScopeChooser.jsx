import { AlertTriangle } from "lucide-react";
import { SCOPE_COPY } from "@/lib/erasure";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

/**
 * Choosing what an erasure covers. The two options are described in full,
 * because the difference between them is the difference between leaving and
 * emptying the house.
 */
export default function ScopeChooser({ value, onChange, ownerBlocked }) {
  const { t } = useLanguage();
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("whatShouldBeErased")}>
      {Object.entries(SCOPE_COPY).map(([key, copy]) => {
        const selected = value === key;
        const blocked = key === "account" && ownerBlocked;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={blocked}
            onClick={() => onChange(key)}
            className={cn(
              "rounded-2xl border p-4 text-left transition-colors",
              selected ? "border-primary bg-primary/5" : "border-border/70 bg-card hover:border-primary/40",
              blocked && "cursor-not-allowed opacity-60",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">{t(copy.label)}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "h-4 w-4 shrink-0 rounded-full border-2",
                  selected ? "border-primary bg-primary" : "border-border",
                )}
              />
            </span>
            <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">{t(copy.detail)}</span>
            {blocked ? (
              <span className="mt-2 flex items-start gap-1.5 text-xs text-warm-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                {t("yourAccountHoldsThisCareSpace")}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}