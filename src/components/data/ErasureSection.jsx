import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import ErasureList from "@/components/data/ErasureList";
import ScopeChooser from "@/components/data/ScopeChooser";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { listMyErasures, requestErasure } from "@/lib/fns/erasure";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";

/**
 * Asking for information to be erased. Nothing is deleted here: the request is
 * recorded, and a person reviews it. The copy is explicit about which
 * information is personal and which is shared, because that is the difference
 * that decides what can actually go.
 */
export default function ErasureSection({ role }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useQuery({ queryKey: ["erasures"], queryFn: () => listMyErasures() });

  // An owner's account holds the care space, so their only route is the space itself.
  const [scope, setScope] = useState(role === "owner" ? "care_space" : "account");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [askOpen, setAskOpen] = useState(false);

  const submit = useMutation({
    mutationFn: () => requestErasure({ data: { scope, reason: reason.trim(), confirmed } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["erasures"] });
      setAskOpen(false);
      setConfirmed(false);
      setReason("");
      toast.success("Your request has been received. Nothing has been deleted.");
    },
    onError: (error) => {
      setAskOpen(false);
      toast.error(error?.message || "That request could not be sent.");
    },
  });

  if (isError) return <QueryError retry={refetch} />;

  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-border/70 bg-card p-6">
        <h2 className="font-display text-xl text-foreground">{t("requestErasure")}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          You can ask for your information to be erased. A request is reviewed by a person before
          anything is deleted, and you can cancel it while it is still open.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-secondary p-4">
            <h3 className="text-sm font-medium text-foreground">{t("whatBelongsToYou")}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Your name, your email address, your photograph on the members list, and your access to
              this care space. These can be erased.
            </p>
          </div>
          <div className="rounded-2xl bg-secondary p-4">
            <h3 className="text-sm font-medium text-foreground">{t("whatIsShared")}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              The memories, photographs, recordings, reminders and notes in this care space belong to
              everyone in it — including memories you added. Erasing your account does not remove
              them.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <ScopeChooser value={scope} onChange={setScope} ownerBlocked={role === "owner"} />
        </div>

        <div className="mt-4">
          <Label htmlFor="erasure-reason" className="text-sm">
            {t("anythingYouWouldLikeTheReviewer")}
          </Label>
          <Textarea
            id="erasure-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={1000}
            className="mt-2 rounded-2xl"
            placeholder={t("forExampleIAmNoLonger")}
          />
        </div>

        <div className="mt-4 flex items-start gap-3">
          <Checkbox
            id="erasure-confirm"
            checked={confirmed}
            onCheckedChange={(value) => setConfirmed(value === true)}
            className="mt-0.5"
          />
          <Label htmlFor="erasure-confirm" className="text-sm font-normal leading-relaxed text-muted-foreground">
            I understand what this request covers, and that nothing is deleted until someone reviews
            it and I am told the outcome.
          </Label>
        </div>

        <Button
          className="mt-5 rounded-full"
          onClick={() => setAskOpen(true)}
          disabled={!confirmed || submit.isPending}
        >
          {submit.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.8} />
          ) : (
            <ShieldQuestion className="mr-2 h-4 w-4" strokeWidth={1.8} />
          )}
          Send erasure request
        </Button>
      </div>

      <div className="rounded-3xl border border-border/70 bg-card p-6">
        <h2 className="font-display text-lg text-foreground">{t("yourRequests")}</h2>
        <div className="mt-3">
          <ErasureList items={data?.items || []} />
        </div>
      </div>

      <AlertDialog open={askOpen} onOpenChange={setAskOpen}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("sendThisErasureRequest")}</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              {scope === "care_space"
                ? "You are asking for the whole care space to be erased. That would include every memory, photograph and recording other members have added. It will not happen until a reviewer approves it, and you will see each step here."
                : "You are asking for your own account details to be erased and your access to be revoked. The shared memories, photographs and reminders in this care space will stay."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">{t("notYet")}</AlertDialogCancel>
            <AlertDialogAction className="rounded-full" onClick={() => submit.mutate()}>
              {t("sendRequest")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}