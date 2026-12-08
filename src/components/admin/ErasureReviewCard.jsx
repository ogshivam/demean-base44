import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import RequestStatus from "@/components/data/RequestStatus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AUTHORITY, SCOPE_COPY } from "@/lib/erasure";
import { completeErasure, decideErasure } from "@/lib/fns/erasure";
import { useLanguage } from "@/lib/language";

const when = (value) => (value ? new Date(value).toLocaleString("en-GB", { timeZone: "UTC" }) + " UTC" : "");

/** One erasure request, as the administrator reviewing it sees it. */
export default function ErasureReviewCard({ item }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(null);
  const [note, setNote] = useState("");
  const [confirmation, setConfirmation] = useState("");

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["erasure-queue"] });
    queryClient.invalidateQueries({ queryKey: ["erasures"] });
  };

  const decide = useMutation({
    mutationFn: () => decideErasure({ data: { id: item.id, action: pending.action, note } }),
    onSuccess: () => {
      refresh();
      setPending(null);
      setNote("");
      toast.success("Recorded");
    },
    onError: (error) => toast.error(error?.message || "That could not be recorded."),
  });

  const complete = useMutation({
    mutationFn: () => completeErasure({ data: { id: item.id, confirmation } }),
    onSuccess: (result) => {
      refresh();
      setPending(null);
      setConfirmation("");
      if (result.status === "completed") toast.success("Erasure completed and checked");
      else toast.warning("Erasure carried out, but some records remain");
    },
    onError: (error) => toast.error(error?.message || "The erasure could not be completed."),
  });

  const scope = SCOPE_COPY[item.scope] || SCOPE_COPY.account;

  return (
    <div className="rounded-3xl border border-border/70 bg-card p-6">
      <div className="flex flex-wrap items-center gap-2">
        <RequestStatus status={item.status} />
        <span className="text-xs text-muted-foreground">
          {scope.label} · {when(item.created_date)}
        </span>
      </div>

      <h3 className="mt-3 font-display text-lg text-foreground">
        {item.requester_name || "Requester"}{" "}
        <span className="text-sm font-normal text-muted-foreground">
          {item.requester_email ? `· ${item.requester_email}` : ""} · {item.requester_role}
        </span>
      </h3>

      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="w-28 shrink-0 text-muted-foreground">{t("space")}</dt>
          <dd className="text-foreground">{item.care_space_name || item.subject_name || "—"}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-28 shrink-0 text-muted-foreground">Authority</dt>
          <dd className={item.authority === "unclear" && !item.verified_at ? "text-destructive" : "text-foreground"}>
            {AUTHORITY[item.authority] || item.authority}
            {item.verified_at ? ` · confirmed ${when(item.verified_at)}` : ""}
          </dd>
        </div>
        {item.reason ? (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-muted-foreground">{t("theirNote")}</dt>
            <dd className="whitespace-pre-line text-foreground">{item.reason}</dd>
          </div>
        ) : null}
        {item.status_note ? (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-muted-foreground">{t("reviewNote")}</dt>
            <dd className="whitespace-pre-line text-foreground">{item.status_note}</dd>
          </div>
        ) : null}
      </dl>

      {item.authority === "unclear" && !item.verified_at ? (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/5 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          Authority is not established. This cannot be approved until someone confirms it, and
          nothing will be deleted in the meantime.
        </p>
      ) : null}

      {item.deletion_report ? (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground/80">{t("deletionReport")}</summary>
          <div className="mt-2 whitespace-pre-line">{item.deletion_report}</div>
        </details>
      ) : null}

      {item.actions.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {item.actions.map((action) => (
            <Button
              key={action.action}
              size="sm"
              variant={action.action === "reject" ? "outline" : action.action === "complete" ? "destructive" : "default"}
              className="rounded-full"
              onClick={() => {
                setPending(action);
                setNote("");
                setConfirmation("");
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}

      <Dialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle>{pending?.label}</DialogTitle>
            <DialogDescription className="leading-relaxed">
              {pending?.action === "complete"
                ? item.scope === "care_space"
                  ? "This deletes every memory, photograph, recording, reminder and note in the care space, for every member. It cannot be undone."
                  : "This clears the person's details from their membership and revokes their access. Shared memories stay."
                : "This is recorded on the request and shown to the person who asked."}
            </DialogDescription>
          </DialogHeader>

          {pending?.requiresNote ? (
            <div>
              <Label htmlFor="erasure-note" className="text-sm">
                {t("noteForThePerson")}
              </Label>
              <Textarea
                id="erasure-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="mt-2 rounded-2xl"
                placeholder={t("forExamplePleaseConfirmYourRelationship")}
              />
            </div>
          ) : null}

          {pending?.requiresConfirmation ? (
            <div>
              <Label htmlFor="erasure-confirm-text" className="text-sm">
                {t("typeEraseToConfirm")}
              </Label>
              <Input
                id="erasure-confirm-text"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="mt-2 rounded-2xl"
                autoComplete="off"
              />
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" className="rounded-full" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              className="rounded-full"
              variant={pending?.action === "complete" ? "destructive" : "default"}
              onClick={() => (pending?.action === "complete" ? complete.mutate() : decide.mutate())}
              disabled={decide.isPending || complete.isPending}
            >
              {decide.isPending || complete.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.8} />
              ) : null}
              {pending?.action === "complete" ? "Carry out erasure" : "Record this step"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}