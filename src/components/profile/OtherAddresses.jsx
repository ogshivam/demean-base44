import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import AddressDialog from "@/components/profile/AddressDialog";
import { removeCareAddress } from "@/lib/fns/care-profile";
import { formatDateTime } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

/** The addresses beyond home — each with its own visibility and review date. */
export default function OtherAddresses({ addresses = [], canEdit, canRemove, onChanged }) {
  const { t } = useLanguage();
  const remove = useServerFn(removeCareAddress);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (address) => {
    setEditing(address);
    setDialogOpen(true);
  };

  const confirmRemove = async () => {
    if (!pendingRemove) return;
    await remove({ data: { id: pendingRemove.id } });
    setPendingRemove(null);
    onChanged();
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-primary">
            <MapPin className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg text-foreground">{t("otherAddresses")}</h2>
            <p className="text-xs text-muted-foreground">{t("theClinicADayCentreA")}</p>
          </div>
        </div>
        {canEdit ? (
          <Button variant="outline" size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" />
            {t("addAnAddress")}
          </Button>
        ) : null}
      </div>

      {addresses.length ? (
        <ul className="mt-4 space-y-3">
          {addresses.map((address) => (
            <li key={address.id} className="rounded-xl border border-border/70 px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">{address.label}</p>
                    <Badge variant="outline">
                      {address.patient_visible ? t("patientCanSeeThis") : t("careTeamOnly")}
                    </Badge>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm text-foreground">{address.address}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {address.reviewed_at
                      ? `Checked ${formatDateTime(address.reviewed_at)}${address.reviewed_by_name ? ` by ${address.reviewed_by_name}` : ""}`
                      : t("notCheckedYet")}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {canEdit ? (
                    <Button variant="ghost" size="sm" onClick={() => openEdit(address)}>
                      <Pencil className="h-4 w-4" />
                      {t("edit")}
                    </Button>
                  ) : null}
                  {canRemove ? (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setPendingRemove(address)}>
                      <Trash2 className="h-4 w-4" />
                      {t("remove")}
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("noOtherAddressesYetHomeIs")}
        </p>
      )}

      <AddressDialog open={dialogOpen} onOpenChange={setDialogOpen} address={editing} onSaved={onChanged} />

      <ConfirmDialog
        open={!!pendingRemove}
        onOpenChange={(open) => !open && setPendingRemove(null)}
        title={t("removeThisAddress")}
        description={`"${pendingRemove?.label || t("thisAddress")}" will be taken off the patient's screen. The change is recorded in the care space history.`}
        confirmLabel="Remove"
        destructive
        onConfirm={confirmRemove}
      />
    </section>
  );
}