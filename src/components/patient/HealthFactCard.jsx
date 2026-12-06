import { HeartPulse, Info, Pill, ShieldAlert } from "lucide-react";

export const KIND_META = {
  condition: { icon: HeartPulse, label: "kindCondition", tone: "text-primary" },
  allergy: { icon: ShieldAlert, label: "kindAllergy", tone: "text-destructive" },
  medicine: { icon: Pill, label: "kindMedicine", tone: "text-accent" },
  other: { icon: Info, label: "kindOther", tone: "text-muted-foreground" },
};

/** One recorded fact, set large enough to read at a glance. */
export default function HealthFactCard({ fact, t }) {
  const meta = KIND_META[fact.kind] || KIND_META.other;
  const Icon = meta.icon;

  return (
    <li className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <div className="flex items-center gap-2">
        <Icon className={`h-6 w-6 ${meta.tone}`} strokeWidth={1.8} aria-hidden="true" />
        <p className="text-base font-medium text-muted-foreground">{t(meta.label)}</p>
      </div>
      <p className="mt-2 font-display text-2xl leading-snug text-foreground">{fact.title}</p>
      {fact.detail ? <p className="mt-2 text-xl leading-relaxed text-foreground">{fact.detail}</p> : null}
    </li>
  );
}