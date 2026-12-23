import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import NaturalReminderDialog from "@/components/reminders/NaturalReminderDialog";
import { listReminderRequests, resolveReminderRequest, sendReminderRequest } from "@/lib/fns/reminder-requests";
import { useLanguage } from "@/lib/language";

// The entity's own enum. Rendering request.status raw put the machine word
// "pending" on the patient's screen, in English, in every language.
const STATUS_KEY = {
  pending: "reqStatusPending",
  reviewing: "reqStatusReviewing",
  accepted: "reqStatusAccepted",
  declined: "reqStatusDeclined",
  cancelled: "reqStatusCancelled",
};

export default function ReminderRequests({ patient }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [wording, setWording] = useState("");
  const [selected, setSelected] = useState(null);
  // Once a minute, not every thirty seconds: this poll re-resolves the caller's
  // access on every tick, and a request waiting for review is not urgent.
  const requests = useQuery({ queryKey: ["reminder-requests"], queryFn: () => listReminderRequests(), refetchInterval: 60000 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["reminder-requests"] });
  const send = useMutation({
    mutationFn: () => sendReminderRequest({ data: { wording: wording.trim() } }),
    onSuccess: (result) => { setWording(""); refresh(); if (!result.duplicate && !result.notified) toast.warning(t("requestSavedNotToldKey")); else toast.success(t(result.duplicate ? "requestAlreadyWaiting" : "requestWaitingForReview")); },
    onError: () => toast.error(t("requestNotSent")),
  });
  const resolve = useMutation({
    mutationFn: (data) => resolveReminderRequest({ data }),
    onSuccess: refresh,
    onError: () => { refresh(); toast.error(t("requestCouldNotBeUpdated")); },
  });
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold">{t(patient ? "askFamilyForReminder" : "reminderRequestsHeading")}</h2>
      {patient ? <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); send.mutate(); }}>
        <label htmlFor="request-reminder" className="text-sm">{t("whatWouldYouLikeToRemember")}</label>
        <Textarea id="request-reminder" value={wording} maxLength={300} onChange={(event) => setWording(event.target.value)} />
        <Button type="submit" disabled={wording.trim().length < 3 || send.isPending}>{t("askFamily")}</Button>
      </form> : null}
      {requests.isError ? <p role="alert">{t("requestsCouldNotBeLoaded")}</p> : null}
      {requests.isLoading ? <p role="status">{t("loadingRequests")}</p> : null}
      {!requests.isLoading && !requests.isError && !(requests.data?.items || []).length ? (
        <p className="text-sm text-muted-foreground">{t("noRequestsYet")}</p>
      ) : null}
      {(requests.data?.items || []).map((request) => <div key={request.id} className="space-y-2 border-t border-border pt-3">
        <p className="whitespace-pre-wrap">{request.wording}</p>
        <p className="text-sm text-muted-foreground">{t(STATUS_KEY[request.status] || "reqStatusPending")}</p>
        {(request.status === "pending" || (!patient && request.can_resume)) ? <div className="flex flex-wrap gap-2">
          {patient ? <Button variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: request.id, outcome: "cancelled" })}>{t("cancelRequest")}</Button> : <>
            <Button disabled={resolve.isPending} onClick={() => setSelected(request)}>{t("reviewAndSave")}</Button>
            {request.status === "pending" ? <Button variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: request.id, outcome: "declined" })}>{t("decline")}</Button> : null}
          </>}
        </div> : null}
      </div>)}
      {!patient && selected ? <NaturalReminderDialog open={!!selected} initialText={selected.wording} sourceRequestId={selected.id} existingRequestId={selected.review_request_id} onOpenChange={(open) => { if (!open) { setSelected(null); refresh(); } }} onSaved={refresh} /> : null}
    </section>
  );
}