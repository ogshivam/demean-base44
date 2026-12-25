import { Pencil, Phone, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

const AUTHORITY_LABEL = {
  family: "navGroupFamily",
  friend: "friend",
  clinician: "kindClinician",
  emergency: "emergencyKind",
  other: "kindOther",
};

/** One contact as the care team sees it, with its review date and visibility. */
export default function ContactRow({ contact, onEdit, onRemove, canEdit, canRemove }) {
  const { t } = useLanguage();
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-foreground">{contact.name}</p>
            <Badge variant="secondary">{t(AUTHORITY_LABEL[contact.authority] || "kindOther")}</Badge>
            {contact.patient_visible ? (
              <Badge variant="outline">{t("patientCanSeeThis")}</Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                {t("careTeamOnly")}
              </Badge>
            )}
          </div>
          {contact.relation ? <p className="mt-1 text-sm text-muted-foreground">{contact.relation}</p> : null}
          <p className="mt-2 flex items-center gap-2 text-sm text-foreground">
            <Phone className="h-4 w-4 text-muted-foreground" strokeWidth={1.7} aria-hidden="true" />
            {contact.phone}
          </p>
          {contact.note ? <p className="mt-1 text-sm text-muted-foreground">{contact.note}</p> : null}
          <p className="mt-2 text-xs text-muted-foreground">
            {contact.reviewed_at
              ? `Checked ${formatDateTime(contact.reviewed_at)}${contact.reviewed_by_name ? ` by ${contact.reviewed_by_name}` : ""}`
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