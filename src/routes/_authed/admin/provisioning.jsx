import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { provisionAdmin } from "@/lib/fns/admin";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/admin/provisioning")({
  head: () => ({ meta: [{ title: "Provisioning — Demean" }] }),
  component: ProvisioningPage,
});

function ProvisioningPage() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  const invite = useMutation({
    mutationFn: () => provisionAdmin({ data: { email: email.trim() } }),
    onSuccess: (result) => {
      setEmail("");
      queryClient.invalidateQueries({ queryKey: ["platform-users"] });
      toast.success(`Administrator invitation sent to ${result.email}`);
    },
    onError: (mutationError) => setError(mutationError?.message || "That invitation could not be sent."),
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("provisioning")}
        description={t("administratorsAreCreatedOnlyByAnother")}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
        <form
          className="space-y-5 rounded-3xl border border-border/70 bg-card p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!email.trim()) return setError("Please enter an email address.");
            setError("");
            invite.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="admin-email">{t("inviteAnAdministrator")}</Label>
            <Input
              id="admin-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="colleague@example.com"
              maxLength={160}
              className="h-12 scroll-mt-24 sm:h-11"
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              They receive the standard platform invitation. Administrators can manage accounts — but cannot open any
              family’s memories.
            </p>
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <Button type="submit" className="h-12 w-full rounded-full sm:h-10 sm:w-auto" disabled={invite.isPending}>
            {invite.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" strokeWidth={1.9} />}
            Send administrator invitation
          </Button>
        </form>

        <section className="rounded-3xl border border-border/70 bg-card p-5 sm:p-6">
          <h2 className="font-display text-xl text-foreground">{t("howAdministratorAccessBegins")}</h2>
          <ol className="mt-4 max-w-prose space-y-3 text-sm leading-relaxed text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">1.</span> One designated account is made administrator during
              a controlled setup step, outside the app.
            </li>
            <li>
              <span className="font-medium text-foreground">2.</span> That administrator invites further administrators
              from this page.
            </li>
            <li>
              <span className="font-medium text-foreground">3.</span> Every provisioning action is written to the audit
              log.
            </li>
          </ol>
          <p className="mt-4 rounded-2xl bg-secondary/60 p-4 text-xs leading-relaxed text-muted-foreground">
            If no administrator exists yet, set the role on the first account from the app’s App Users page. The
            application itself cannot grant it.
          </p>
        </section>
      </div>
    </div>
  );
}