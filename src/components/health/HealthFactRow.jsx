import { Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KIND_META } from "@/components/patient/HealthFactCard";
import { formatDateTime } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

const KIND_LABEL = {
  condition: "kindCondition",
  allergy: "kindAllergy",
  medicine: "kindMedicine",
  care_note: "kindCareNote",
  clinician: "kindClinician",
  other: "kindOther",
};

/** One health note as the care team sees it. */
export default function HealthFactRow({ fact, onEdit, onRemove, canEdit, canRemove }) {
  const { t } = useLanguage();
  const meta = KIND_META[fact.kind] || KIND_META.other;
  const Icon = meta.icon;

  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Icon className={`h-4 w-4 ${meta.tone}`} strokeWidth={1.8} aria-hidden="true" />
            <p className="font-medium text-foreground">{fact.title}</p>
            <Badge variant="secondary">{t(KIND_LABEL[fact.kind] || "kindOther")}</Badge>
            {fact.patient_visible ? (
              <Badge variant="outline">{t("patientCanSeeThis")}</Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                {t("careTeamOnly")}
              </Badge>
            )}
          </div>
          {fact.detail ? <p className="mt-1 text-sm text-foreground">{fact.detail}</p> : null}
          {fact.phone ? <p className="mt-1 text-sm text-foreground">{fact.phone}</p> : null}
          <p className="mt-2 text-xs text-muted-foreground">
            {fact.reviewed_at
              ? `Checked ${formatDateTime(fact.reviewed_at)}${fact.reviewed_by_name ? ` by ${fact.reviewed_by_name}` : ""}`
              : t("notCheckedYet")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canEdit ? (
            <Button variant="ghost" size="sm" onClick={onEdit}>
              <Pencil className="h-4 w-4" />
              {t("edit")}
            </Button>
          ) : null}
          {canRemove ? (
            <Button variant="ghost" size="sm" onClick={onRemove} className="text-destructive">
              <Trash2 className="h-4 w-4" />
              {t("remove")}
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}