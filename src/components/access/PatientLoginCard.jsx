import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setPatientLogin } from "@/lib/fns/access";
import { useLanguage } from "@/lib/language";

/**
 * The patient signs in with the ordinary platform login; only their screen is
 * simplified. The seat is bound to their email and activates when they first
 * sign in.
 */
export default function PatientLoginCard({ currentEmail }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(currentEmail || "");

  const save = useMutation({
    mutationFn: () => setPatientLogin({ data: { email: email.trim() } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      queryClient.invalidateQueries({ queryKey: ["members"] });
      toast.success("Patient sign-in set up");
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl text-foreground">{t("patientSignIn")}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            They sign in once on their own device and stay signed in. Their screen only ever shows Today, their memories
            and their people.
          </p>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (!email.trim()) return toast.error("Please enter their email address.");
              save.mutate();
            }}
          >
            <div className="flex-1 space-y-2">
              <Label htmlFor="patient-email">{t("theirEmailAddress")}</Label>
              <Input
                id="patient-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="margaret@example.com"
                maxLength={160}
              />
            </div>
            <Button type="submit" variant="outline" className="rounded-full" disabled={save.isPending}>
              {save.isPending ? "Saving…" : currentEmail ? "Update" : "Send invitation"}
            </Button>
          </form>
          {currentEmail ? (
            <p className="mt-2 text-xs text-muted-foreground">Currently set to {currentEmail}.</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}