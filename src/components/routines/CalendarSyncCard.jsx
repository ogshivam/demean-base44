import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Loader2, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { GOOGLE_CALENDAR_CONNECTOR_ID } from "@/lib/calendar-connector";
import { clearCalendarSync, getCalendarSync, syncRoutinesToCalendar } from "@/lib/fns/calendar-sync";

const when = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
};

/**
 * One caregiver's own Google Calendar. The signed-in caregiver is the one whose
 * calendar is read and written, so this card lives on the caregiver's own
 * Routines screen behind the app's sign-in gate.
 */
export default function CalendarSyncCard() {
  const queryClient = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const poll = useRef(null);

  const { data } = useQuery({ queryKey: ["calendar-sync"], queryFn: () => getCalendarSync() });

  useEffect(() => () => clearInterval(poll.current), []);

  const sync = useMutation({
    mutationFn: () => syncRoutinesToCalendar(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["calendar-sync"] });
      if (result?.connected) {
        toast.success(
          result.synced === 0
            ? "No planned routines to add yet."
            : `${result.synced} routine${result.synced === 1 ? "" : "s"} in your Google Calendar.`,
        );
      }
    },
    onError: (err) => setError(err?.message || "Your calendar could not be updated just now."),
  });

  const disconnect = useMutation({
    mutationFn: async () => {
      await clearCalendarSync();
      await base44.connectors.disconnectAppUser(GOOGLE_CALENDAR_CONNECTOR_ID);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["calendar-sync"] });
      // Never "all gone" when some events are still there: `ok` is false while
      // any removal is outstanding.
      if (result?.ok === false) {
        toast.message(
          `Disconnected, but ${result.pending_removal} event${result.pending_removal === 1 ? "" : "s"} could not be removed from your calendar. Reconnect and sync to try again, or delete them yourself.`,
        );
      } else {
        toast.success("Your Google Calendar is no longer connected.");
      }
    },
    onError: (err) => setError(err?.message || "The calendar could not be disconnected just now."),
  });

  // The consent tab reports back only by closing, so the card watches for that.
  async function connect() {
    setError("");
    setConnecting(true);
    try {
      const url = await base44.connectors.connectAppUser(GOOGLE_CALENDAR_CONNECTOR_ID);
      const popup = window.open(url, "_blank");
      poll.current = setInterval(() => {
        if (popup && !popup.closed) return;
        clearInterval(poll.current);
        setConnecting(false);
        queryClient.invalidateQueries({ queryKey: ["calendar-sync"] }).then(() => sync.mutate());
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err?.message || "Google Calendar could not be opened.");
    }
  }

  if (!data?.available) return null;

  const count = data.routine_ids?.length || 0;

  return (
    <div className="rounded-3xl border border-border/70 bg-card p-5">
      <div className="flex items-start gap-3">
        <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-accent" strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-foreground">Your Google Calendar</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {data.connected
              ? count
                ? `${count} routine${count === 1 ? "" : "s"} from this care space ${count === 1 ? "is" : "are"} in your own calendar.`
                : "Connected. Sync to add the planned routines to your own calendar."
              : "Keep these routines in your own Google Calendar, alongside everything else in your day."}
          </p>
          {data.pending_removal ? (
            <p role="status" className="mt-2 text-sm text-warm-foreground">
              {data.pending_removal} event{data.pending_removal === 1 ? "" : "s"} could not be removed from your calendar yet. Syncing again will try once more.
            </p>
          ) : null}

          {data.connected && data.last_synced_at ? (
            <p className="mt-1 text-xs text-muted-foreground">Last synced {when(data.last_synced_at)} UTC</p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {data.connected ? (
          <>
            <Button
              className="rounded-full"
              onClick={() => {
                setError("");
                sync.mutate();
              }}
              disabled={sync.isPending}
            >
              {sync.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              )}
              {sync.isPending ? "Syncing…" : "Sync now"}
            </Button>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setError("");
                disconnect.mutate();
              }}
              disabled={disconnect.isPending}
            >
              <Unplug className="mr-2 h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              {disconnect.isPending ? "Disconnecting…" : "Disconnect"}
            </Button>
          </>
        ) : (
          <Button className="rounded-full" onClick={connect} disabled={connecting}>
            {connecting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CalendarDays className="mr-2 h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            )}
            {connecting ? "Opening Google…" : "Connect Google Calendar"}
          </Button>
        )}
      </div>
    </div>
  );
}