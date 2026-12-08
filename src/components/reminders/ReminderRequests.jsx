import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import NaturalReminderDialog from "@/components/reminders/NaturalReminderDialog";
import { listReminderRequests, resolveReminderRequest, sendReminderRequest } from "@/lib/fns/reminder-requests";
import { useLanguage } from "@/lib/language";

export default function ReminderRequests({ patient }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [wording, setWording] = useState("");
  const [selected, setSelected] = useState(null);
  const requests = useQuery({ queryKey: ["reminder-requests"], queryFn: () => listReminderRequests(), refetchInterval: 30000 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["reminder-requests"] });
  const send = useMutation({
    mutationFn: () => sendReminderRequest({ data: { wording: wording.trim() } }),
    onSuccess: (result) => { setWording(""); refresh(); if (!result.duplicate && !result.notified) toast.warning("Your request was saved, but family notification could not be confirmed. Please tell them directly."); else toast.success(result.duplicate ? "That request is already waiting." : "Your request is waiting for family review."); },
    onError: () => toast.error("The request could not be sent. Please try again."),
  });
  const resolve = useMutation({
    mutationFn: (data) => resolveReminderRequest({ data }),
    onSuccess: refresh,
    onError: () => { refresh(); toast.error("The request could not be updated. Please refresh and check its status."); },
  });
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold">{patient ? "Ask your family for a reminder" : "Reminder requests"}</h2>
      {patient ? <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); send.mutate(); }}>
        <label htmlFor="request-reminder" className="text-sm">{t("whatWouldYouLikeToRemember")}</label>
        <Textarea id="request-reminder" value={wording} maxLength={300} onChange={(event) => setWording(event.target.value)} />
        <Button type="submit" disabled={wording.trim().length < 3 || send.isPending}>{t("askFamily")}</Button>
      </form> : null}
      {requests.isError ? <p role="alert">{t("requestsCouldNotBeLoaded")}</p> : null}
      {(requests.data?.items || []).map((request) => <div key={request.id} className="space-y-2 border-t border-border pt-3">
        <p className="whitespace-pre-wrap">{request.wording}</p>
        <p className="text-sm text-muted-foreground">{request.status}</p>
        {(request.status === "pending" || (!patient && request.can_resume)) ? <div className="flex flex-wrap gap-2">
          {patient ? <Button variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: request.id, outcome: "cancelled" })}>{t("cancelRequest")}</Button> : <>
            <Button disabled={resolve.isPending} onClick={() => setSelected(request)}>{t("reviewAndSave")}</Button>
            {request.status === "pending" ? <Button variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: request.id, outcome: "declined" })}>Decline</Button> : null}
          </>}
        </div> : null}
      </div>)}
      {!patient && selected ? <NaturalReminderDialog open={!!selected} initialText={selected.wording} sourceRequestId={selected.id} existingRequestId={selected.review_request_id} onOpenChange={(open) => { if (!open) { setSelected(null); refresh(); } }} onSaved={refresh} /> : null}
    </section>
  );
}
