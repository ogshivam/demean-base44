import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import MemberCard from "@/components/access/MemberCard";
import PermissionHistory from "@/components/access/PermissionHistory";
import PageHeader from "@/components/app/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listMembers, revokeMember } from "@/lib/fns/access";

export const Route = createFileRoute("/_authed/caregiver/permissions")({
  head: () => ({ meta: [{ title: "People & access — Demean" }] }),
  component: PermissionsPage,
});

function PermissionsPage() {
  const queryClient = useQueryClient();
  const [pendingRevoke, setPendingRevoke] = useState(null);

  const { data, isLoading, error } = useQuery({ queryKey: ["members"], queryFn: () => listMembers(), refetchInterval: 4 * 60 * 1000 });

  const revoke = useMutation({
    mutationFn: (memberId) => revokeMember({ data: { member_id: memberId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Access removed");
    },
    onError: (mutationError) => toast.error(mutationError?.message || "That could not be changed."),
  });

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="People & access" />
        <EmptyState
          icon={ShieldAlert}
          title="You cannot see this"
          body="Managing people and permissions is the owner's job. Ask them if you need access changed."
        />
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="People & access"
        description={
          data.isOwner
            ? "Each person gets exactly the actions you choose — nothing more. Changes take effect on their next request."
            : "The people in this care space and what they are permitted to do."
        }
        actions={
          data.isOwner ? (
            <Button asChild className="rounded-full">
              <Link to="/caregiver/invitations">
                <Mail className="mr-2 h-4 w-4" strokeWidth={1.9} />
                Invite someone
              </Link>
            </Button>
          ) : null
        }
      />

      <section className="space-y-3">
        <h2 className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Members</h2>
        {data.members
          .filter((member) => member.role !== "patient")
          .map((member) => (
            <MemberCard key={member.id} member={member} isOwner={data.isOwner} onRevoke={setPendingRevoke} />
          ))}
      </section>

      {data.isOwner ? <PermissionHistory /> : null}

      {data.isOwner ? (
        <p className="rounded-2xl bg-secondary/60 px-5 py-4 text-xs leading-relaxed text-muted-foreground">
          The patient’s own sign-in, their details and consent records live under{" "}
          <Link to="/caregiver/settings" className="font-medium text-primary hover:underline">
            Care space
          </Link>
          .
        </p>
      ) : null}

      <ConfirmDialog
        open={!!pendingRevoke}
        onOpenChange={(open) => !open && setPendingRevoke(null)}
        title="Remove this person's access?"
        description="They will lose access on their next request. Their past contributions stay in the care space, and the change is recorded in the activity history."
        confirmLabel="Remove access"
        destructive
        onConfirm={() => revoke.mutateAsync(pendingRevoke.id)}
      />
    </div>
  );
}
