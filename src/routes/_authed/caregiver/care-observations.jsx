import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import QueryError from "@/components/common/QueryError";
import {
  getFunctioningActivities,
  listCareObservations,
  listFunctioningLogs,
  saveCareObservation,
  saveFunctioningActivity,
  saveFunctioningLog,
} from "@/lib/fns/care-observations";
import { getConsultationReport } from "@/lib/fns/exports";

export const Route = createFileRoute("/_authed/caregiver/care-observations")({
  head: () => ({ meta: [{ title: "Caregiver observations — Demean" }] }),
  component: CareObservationsPage,
});

const FUNCTIONING_OPTIONS = [
  { value: "independent", label: "Independent" },
  { value: "reminder", label: "Needed a reminder" },
  { value: "assistance", label: "Needed assistance" },
  { value: "not_observed", label: "Not observed" },
];

const OBSERVATION_FIELDS = [
  ["memory_concern", "Memory concern"],
  ["communication", "Communication"],
  ["mood", "Mood"],
  ["sleep", "Sleep"],
  ["appetite", "Appetite"],
  ["mobility", "Mobility"],
  ["functioning", "Everyday functioning"],
  ["assistance_needed", "Assistance needed"],
];

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

/**
 * C3/C4/C6 in one caregiver-only screen: today's observation, daily
 * functioning for a small set of chosen activities, and a downloadable
 * consultation report for the last 30 days — the same window and helpers the
 * server already gates and tests cover.
 */
function CareObservationsPage() {
  const queryClient = useQueryClient();
  const from = daysAgo(29);
  const to = today();

  const activitiesQuery = useQuery({ queryKey: ["functioning-activities"], queryFn: () => getFunctioningActivities() });
  const logsQuery = useQuery({
    queryKey: ["functioning-logs", from, to],
    queryFn: () => listFunctioningLogs({ data: { from, to } }),
  });
  const observationsQuery = useQuery({
    queryKey: ["care-observations", from, to],
    queryFn: () => listCareObservations({ data: { from, to } }),
  });

  const [newActivity, setNewActivity] = useState("");
  const [observation, setObservation] = useState({});
  const [reportBusy, setReportBusy] = useState(false);

  const refreshActivities = () => queryClient.invalidateQueries({ queryKey: ["functioning-activities"] });
  const refreshLogs = () => queryClient.invalidateQueries({ queryKey: ["functioning-logs"] });

  const addActivity = useMutation({
    mutationFn: () => saveFunctioningActivity({ data: { name: newActivity.trim() } }),
    onSuccess: () => {
      setNewActivity("");
      refreshActivities();
    },
    onError: (error) => toast.error(error?.message || "That activity could not be added."),
  });

  const logActivity = useMutation({
    mutationFn: ({ activityId, status }) => saveFunctioningLog({ data: { activity_id: activityId, on_date: today(), status } }),
    onSuccess: refreshLogs,
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const saveObservation = useMutation({
    mutationFn: () => saveCareObservation({ data: { on_date: today(), ...observation } }),
    onSuccess: () => {
      toast.success("Today's observation saved.");
      queryClient.invalidateQueries({ queryKey: ["care-observations"] });
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const logsByActivity = new Map();
  for (const log of logsQuery.data?.items || []) {
    if (log.on_date !== today()) continue;
    logsByActivity.set(log.activity_id, log.status);
  }

  const downloadReport = async () => {
    setReportBusy(true);
    try {
      const result = await getConsultationReport({ data: { from, to } });
      const blob = new Blob([result.markdown], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `consultation-report-${from}-to-${to}.md`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error?.message || "The report could not be prepared.");
    } finally {
      setReportBusy(false);
    }
  };

  if (activitiesQuery.isError || logsQuery.isError || observationsQuery.isError) {
    return <QueryError retry={() => { activitiesQuery.refetch(); logsQuery.refetch(); observationsQuery.refetch(); }} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caregiver observations"
        description="What a caregiver noticed, recorded day by day. Never the person's own words."
      />

      <p className="rounded-2xl border border-border bg-secondary/40 px-5 py-4 text-base leading-relaxed text-muted-foreground">
        This is a record, not an assessment. Nothing here scores, diagnoses or predicts.
      </p>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Today's observation</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {OBSERVATION_FIELDS.map(([key, label]) => (
            <Input
              key={key}
              placeholder={label}
              aria-label={label}
              value={observation[key] || ""}
              onChange={(event) => setObservation((current) => ({ ...current, [key]: event.target.value }))}
              maxLength={300}
            />
          ))}
        </div>
        <Textarea
          placeholder="Context (optional)"
          aria-label="Context"
          value={observation.context || ""}
          onChange={(event) => setObservation((current) => ({ ...current, context: event.target.value }))}
          maxLength={1000}
        />
        <Button onClick={() => saveObservation.mutate()} disabled={saveObservation.isPending}>
          {saveObservation.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" /> : null}
          Save today's observation
        </Button>
      </section>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Daily functioning</h2>
        {activitiesQuery.isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : (
          <div className="space-y-3">
            {(activitiesQuery.data?.items || []).map((activity) => (
              <div key={activity.id} className="flex flex-wrap items-center gap-2">
                <span className="w-32 shrink-0 text-base">{activity.name}</span>
                {FUNCTIONING_OPTIONS.map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    variant={logsByActivity.get(activity.id) === option.value ? "default" : "outline"}
                    className="rounded-full"
                    onClick={() => logActivity.mutate({ activityId: activity.id, status: option.value })}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                placeholder="Add an activity to track (e.g. walking, dressing)"
                aria-label="New activity"
                value={newActivity}
                onChange={(event) => setNewActivity(event.target.value)}
                maxLength={80}
              />
              <Button type="button" variant="outline" onClick={() => addActivity.mutate()} disabled={!newActivity.trim() || addActivity.isPending}>
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Consultation report</h2>
        <p className="text-sm text-muted-foreground">
          A dated summary for an appointment, covering the last 30 days: {from} to {to}. No scores, no diagnosis.
        </p>
        <Button onClick={downloadReport} disabled={reportBusy}>
          {reportBusy ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" /> : null}
          Download report
        </Button>
      </section>
    </div>
  );
}
