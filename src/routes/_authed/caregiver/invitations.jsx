import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, Mail, X } from "lucide-react";
import { toast } from "sonner";
import GrantEditor from "@/components/access/GrantEditor";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/datetime";
import { createInvitation, listInvitations, revokeInvitation } from "@/lib/fns/access";
import { DEFAULT_CAREGIVER_GRANTS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/invitations")({
  head: () => ({ meta: [{ title: "Invitations — Demean" }] }),
  component: InvitationsPage,
});

const defaultValue = () => {
  const map = {};
  DEFAULT_CAREGIVER_GRANTS.forEach((grant) => {
    map[grant.resource_type] = grant.allowed_actions;
  });
  return map;
};

const STATUS_STYLE = {
  pending: "bg-accent/15 text-accent-foreground",
  accepted: "bg-primary/10 text-primary",
  revoked: "bg-secondary text-muted-foreground",
  expired: "bg-secondary text-muted-foreground",
};

function InvitationsPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [grants, setGrants] = useState(defaultValue);
  const [role, setRole] = useState("caregiver");
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState("");

  const { data, isLoading, error: queryError } = useQuery({
    queryKey: ["invitations"],
    queryFn: () => listInvitations(),
  });

  const create = useMutation({
    mutationFn: () =>
      createInvitation({
        data: {
          email: email.trim(),
          role,
          grants: Object.entries(grants)
            .filter(([, actions]) => actions.length)
            .map(([resource_type, allowed_actions]) => ({ resource_type, allowed_actions })),
        },
      }),
    onSuccess: (result) => {
      const link = `${window.location.origin}/accept-invitation?token=${result.token}`;
      setIssued({ email: result.email, link, expires_at: result.expires_at });
      setEmail("");
      queryClient.invalidateQueries({ queryKey: ["invitations"] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast.success("Invitation created");
    },
    onError: (mutationError) => setError(mutationError?.message || "That invitation could not be created."),
  });

  const revoke = useMutation({
    mutationFn: (id) => revokeInvitation({ data: { invitation_id: id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invitations"] });
      queryClient.invalidateQueries({ queryKey: ["audit"] });
      toast.success("Invitation cancelled");
    },
    onError: (mutationError) => toast.error(mutationError?.message || "That could not be cancelled."),
  });

  const copy = async (link) => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy — select the link and copy it manually.");
    }
  };

  if (queryError) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("invitations")} />
        <EmptyState icon={Mail} title={t("youCannotInviteAnyone")} body={t("onlyPeopleWithTheInvitationPermission")} />
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56 rounded-xl" />
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Link to="/caregiver/permissions" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
        People &amp; access
      </Link>

      <PageHeader
        title={t("invitations")}
        description={t("invitationsExpireAfterSevenDaysWork")}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_0.85fr]">
        <form
          className="space-y-5 rounded-3xl border border-border/70 bg-card p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!email.trim()) return setError("Please enter their email address.");
            setError("");
            setIssued(null);
            create.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="invite-email">{t("theirEmailAddress")}</Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="sarah@example.com"
              maxLength={160}
            />
          </div>

          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("whatKindOfInvitation")}</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: "caregiver", label: "Caregiver", hint: "Help run the care space" },
                { value: "contributor", label: "Contributor", hint: "Share stories only" },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={role === option.value}
                  onClick={() => setRole(option.value)}
                  className={cn(
                    "rounded-2xl border px-4 py-3 text-left transition-colors",
                    role === option.value
                      ? "border-primary/40 bg-primary/[0.06]"
                      : "border-border hover:border-primary/30",
                  )}
                >
                  <span className="block text-sm font-medium text-foreground">{option.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{option.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {role === "caregiver" ? (
            <div className="space-y-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t("whatTheyMayDo")}</p>
              <GrantEditor value={grants} onChange={setGrants} />
            </div>
          ) : (
            <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              A contributor can share stories and read back their own submissions. They cannot open memories,
              reminders, routines, invitations or the audit history. A caregiver reviews everything they share before
              the patient sees it.
            </p>
          )}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <Button type="submit" className="w-full rounded-full" disabled={create.isPending}>
            <Mail className="mr-2 h-4 w-4" strokeWidth={1.9} />
            {create.isPending ? "Creating invitation…" : "Create invitation"}
          </Button>
        </form>

        <div className="space-y-4">
          {issued ? (
            <div className="rounded-3xl border border-primary/25 bg-primary/[0.06] p-6">
              <p className="flex items-center gap-2 text-sm font-medium text-primary">
                <Check className="h-4 w-4" strokeWidth={2.2} />
                Invitation ready for {issued.email}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Send this link to them. It expires {formatDateTime(issued.expires_at)} and only works for their email
                address.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <Input readOnly value={issued.link} className="h-10 bg-card text-xs" onFocus={(event) => event.target.select()} />
                <Button variant="outline" size="icon" className="shrink-0 rounded-full" onClick={() => copy(issued.link)} aria-label={t("copyLink")}>
                  <Copy className="h-4 w-4" strokeWidth={1.8} />
                </Button>
              </div>
            </div>
          ) : null}

          <div className="rounded-3xl border border-border/70 bg-card p-6">
            <h2 className="font-display text-lg text-foreground">{t("recentInvitations")}</h2>
            {data.length ? (
              <ul className="mt-4 space-y-3">
                {data.map((invitation) => (
                  <li key={invitation.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {invitation.email}
                      <span className="ml-2 text-[11px] capitalize text-muted-foreground">
                        {invitation.role || "caregiver"}
                      </span>
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${STATUS_STYLE[invitation.status] || STATUS_STYLE.pending}`}>
                      {invitation.status}
                    </span>
                    {invitation.status === "pending" && invitation.can_revoke ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                        onClick={() => revoke.mutate(invitation.id)}
                        aria-label={t("cancelInvitation")}
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">{t("noInvitationsYet")}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}