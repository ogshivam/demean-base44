import { statusOf } from "@/lib/erasure";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const TONE = {
  pending: "border-warm/50 bg-warm/20 text-warm-foreground",
  info: "border-primary/25 bg-primary/10 text-primary",
  done: "border-success/30 bg-success/10 text-success",
  alert: "border-destructive/30 bg-destructive/10 text-destructive",
  muted: "border-border bg-muted text-muted-foreground",
};

/** The status of a request, said in words as well as colour. */
export default function RequestStatus({ status, className }) {
  const { t } = useLanguage();
  const copy = statusOf(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        TONE[copy.tone] || TONE.muted,
        className,
      )}
    >
      {t(copy.label)}
    </span>
  );
}