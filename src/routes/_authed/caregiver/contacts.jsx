import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Users } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import ContactDialog from "@/components/contacts/ContactDialog";
import ContactRow from "@/components/contacts/ContactRow";
import HomeAddressCard from "@/components/contacts/HomeAddressCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getHelpAndContacts, removeContact } from "@/lib/fns/contacts";

export const Route = createFileRoute("/_authed/caregiver/contacts")({
  head: () => ({ meta: [{ title: "Help & contacts — Demean" }] }),
  component: CaregiverContactsPage,
});

function CaregiverContactsPage() {
  const queryClient = useQueryClient();
  const remove = useServerFn(removeContact);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["help-contacts"],
    queryFn: () => getHelpAndContacts(),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["help-contacts"] });

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (contact) => {
    setEditing(contact);
    setDialogOpen(true);
  };

  const confirmRemove = async () => {
    if (!pendingRemove) return;
    await remove({ data: { id: pendingRemove.id } });
    await refresh();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help & contacts"
        description="The address and the phone numbers the patient can see and call. Nothing here is shown to them until the care team has checked it, and a number marked care-team-only never reaches their screen or a conversation."
        actions={
          data?.can_create ? (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" />
              Add a contact
            </Button>
          ) : null
        }
      />

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-border bg-card px-5 py-6">
          <p className="text-sm text-foreground">This could not be loaded right now.</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <HomeAddressCard
            address={data?.home_address || ""}
            reviewedAt={data?.address_reviewed_at || ""}
            reviewedByName={data?.address_reviewed_by_name || ""}
            canEdit={!!data?.can_edit}
            onSaved={refresh}
          />

          {data?.contacts?.length ? (
            <ul className="space-y-3">
              {data.contacts.map((contact) => (
                <ContactRow
                  key={contact.id}
                  contact={contact}
                  canEdit={!!data.can_edit}
                  canRemove={!!data.can_delete}
                  onEdit={() => openEdit(contact)}
                  onRemove={() => setPendingRemove(contact)}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Users}
              title="No trusted contacts yet"
              body="Add the people the patient may want to call — a daughter, a neighbour, the clinic. Each number is only spoken to them once you have checked it."
              action={
                data?.can_create ? (
                  <Button onClick={openNew}>
                    <Plus className="h-4 w-4" />
                    Add a contact
                  </Button>
                ) : null
              }
            />
          )}
        </>
      )}

      <ContactDialog open={dialogOpen} onOpenChange={setDialogOpen} contact={editing} onSaved={refresh} />

      <ConfirmDialog
        open={!!pendingRemove}
        onOpenChange={(open) => !open && setPendingRemove(null)}
        title="Remove this contact?"
        description={`${pendingRemove?.name || "This contact"} will stop appearing on the patient's screen. The change is recorded in the care space history.`}
        confirmLabel="Remove"
        destructive
        onConfirm={confirmRemove}
      />
    </div>
  );
}