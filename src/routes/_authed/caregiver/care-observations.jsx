import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import QueryError from "@/components/common/QueryError";
import { useLanguage } from "@/lib/language";
import { formatDateShort } from "@/lib/datetime";
import { OBSERVATION_TEXT_FIELDS, pickObservation } from "@/lib/observation-day";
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
  { value: "independent", label: "functioningIndependent" },
  { value: "reminder", label: "functioningReminder" },
  { value: "assistance", label: "functioningAssistance" },
  { value: "not_observed", label: "functioningNotObserved" },
];

const OBSERVATION_FIELDS = [
  ["memory_concern", "obsMemoryConcern"],
  ["communication", "obsCommunication"],
  ["mood", "obsMood"],
  ["sleep", "obsSleep"],
  ["appetite", "obsAppetite"],
  ["mobility", "obsMobility"],
  ["functioning", "obsFunctioning"],
  ["assistance_needed", "obsAssistance"],
];

// The window's edge only; which day is "today" comes from the server, in the
// care space's own time zone.
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

/**
 * C3/C4/C6 in one caregiver-only screen: today's observation, daily
 * functioning for a small set of chosen activities, and a downloadable
 * consultation report for the last 30 days — the same window and helpers the
 * server already gates and tests cover.
 */
function CareObservationsPage() {
  const { t, language } = useLanguage();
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
  const [dirty, setDirty] = useState(false);

  // The care space's own day. Until the server has said which day that is, the
  // device's date stands in.
  const careDay = observationsQuery.data?.today || to;
  const observations = observationsQuery.data?.items || [];
  const savedToday = pickObservation(
    observations.filter((row) => row.on_date === careDay).map((row) => ({ ...row, updated_date: row.stamp })),
  );
  const savedStamp = savedToday?.stamp || "";

  // What was saved for today comes back into the form. It used to open blank
  // after a reload, so the day looked unrecorded and the next save started a
  // second record. Words being typed are never replaced by a background read.
  useEffect(() => {
    if (dirty) return;
    setObservation(
      savedToday ? Object.fromEntries(OBSERVATION_TEXT_FIELDS.map((field) => [field, savedToday[field] || ""])) : {},
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedStamp, careDay, dirty]);

  const edit = (key) => (event) => {
    setDirty(true);
    setObservation((current) => ({ ...current, [key]: event.target.value }));
  };
  const hasWords = OBSERVATION_TEXT_FIELDS.some((field) => (observation[field] || "").trim());
  const [reportBusy, setReportBusy] = useState(false);

  const refreshActivities = () => queryClient.invalidateQueries({ queryKey: ["functioning-activities"] });
  const refreshLogs = () => queryClient.invalidateQueries({ queryKey: ["functioning-logs"] });

  const addActivity = useMutation({
    mutationFn: () => saveFunctioningActivity({ data: { name: newActivity.trim() } }),
    onSuccess: () => {
      setNewActivity("");
      refreshActivities();
    },
    onError: (error) => toast.error(error?.message || t("thatActivityCouldNotBeAdded")),
  });

  const logActivity = useMutation({
    mutationFn: ({ activityId, status }) => saveFunctioningLog({ data: { activity_id: activityId, on_date: careDay, status } }),
    onSuccess: refreshLogs,
    onError: (error) => toast.error(error?.message || t("saveError")),
  });

  const saveObservation = useMutation({
    mutationFn: () =>
      saveCareObservation({ data: { on_date: careDay, ...observation, ...(savedStamp ? { loaded_stamp: savedStamp } : {}) } }),
    onSuccess: (result) => {
      toast.success(t(result?.updated ? "observationUpdatedToday" : "observationSavedToday"));
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ["care-observations"] });
    },
    onError: (error) => {
      // Someone else saved this day first: show theirs instead of replacing it.
      if (error?.status === 409) {
        toast.error(t("observationChangedElsewhere"));
        setDirty(false);
        queryClient.invalidateQueries({ queryKey: ["care-observations"] });
        return;
      }
      toast.error(error?.message || t("saveError"));
    },
  });

  // Newest first, so if a day holds more than one row for an activity the most
  // recent choice is the one shown.
  const logsByActivity = new Map();
  for (const log of [...(logsQuery.data?.items || [])].sort((a, b) => String(b.stamp).localeCompare(String(a.stamp)))) {
    if (log.on_date !== careDay || logsByActivity.has(log.activity_id)) continue;
    logsByActivity.set(log.activity_id, log.status);
  }

  // One line per earlier day; a day saved more than once shows its latest record.
  const earlier = [];
  const seenDays = new Set([careDay]);
  for (const row of [...observations].sort((a, b) => b.on_date.localeCompare(a.on_date) || String(b.stamp).localeCompare(String(a.stamp)))) {
    if (seenDays.has(row.on_date)) continue;
    seenDays.add(row.on_date);
    earlier.push(row);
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
      toast.error(error?.message || t("theReportCouldNotBePrepared"));
    } finally {
      setReportBusy(false);
    }
  };

  if (activitiesQuery.isError || logsQuery.isError || observationsQuery.isError) {
    return (
      <QueryError
        error={activitiesQuery.error || logsQuery.error || observationsQuery.error}
        retry={() => { activitiesQuery.refetch(); logsQuery.refetch(); observationsQuery.refetch(); }}
      />
    );
  }

  // Nothing is drawn until the reads have answered: the form used to appear,
  // then be replaced by an error once the server refused, as if it had broken.
  if (activitiesQuery.isLoading || logsQuery.isLoading || observationsQuery.isLoading) {
    return <Skeleton className="h-96 rounded-3xl" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("careObservations")}
        description={t("careObservationsDescription")}
      />

      <p className="rounded-2xl border border-border bg-secondary/40 px-5 py-4 text-base leading-relaxed text-muted-foreground">
        {t("thisIsARecordNotAn")}
      </p>

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("todaySObservation")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {OBSERVATION_FIELDS.map(([key, label]) => (
            <Input
              key={key}
              placeholder={t(label)}
              aria-label={t(label)}
              value={observation[key] || ""}
              onChange={edit(key)}
              maxLength={300}
            />
          ))}
        </div>
        <Textarea
          placeholder={t("contextOptional")}
          aria-label={t("context")}
          value={observation.context || ""}
          onChange={edit("context")}
          maxLength={1000}
        />
        {savedToday ? (
          <p className="text-sm text-muted-foreground">
            {t("observationOnRecord", { name: savedToday.created_by_name || t("yourPersonFallback") })}
          </p>
        ) : null}
        <Button onClick={() => saveObservation.mutate()} disabled={saveObservation.isPending || !hasWords || (!!savedToday && !dirty)}>
          {saveObservation.isPending ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" /> : null}
          {t(savedToday ? "updateTodaySObservation" : "saveTodaySObservation")}
        </Button>
      </section>

      {earlier.length ? (
        <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
          <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("earlierObservations")}</h2>
          <ul className="divide-y divide-border/70">
            {earlier.map((row) => (
              <li key={row.id} className="py-3 first:pt-0 last:pb-0">
                <details>
                  <summary className="cursor-pointer text-base font-medium text-foreground">
                    {formatDateShort(row.on_date, language)}
                    {row.created_by_name ? <span className="ml-2 text-sm font-normal text-muted-foreground">{row.created_by_name}</span> : null}
                  </summary>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    {[...OBSERVATION_FIELDS, ["context", "context"]].filter(([key]) => row[key]).map(([key, label]) => (
                      <div key={key}>
                        <dt className="text-muted-foreground">{t(label)}</dt>
                        <dd className="text-foreground">{row[key]}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("functioningHistory")}</h2>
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
                    {t(option.label)}
                  </Button>
                ))}
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                placeholder={t("addAnActivityToTrackE")}
                aria-label={t("newActivity")}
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
        <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("consultationReport")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("consultationReportDescription")} {t("dateRangeFromTo", { from, to })}
        </p>
        <Button onClick={downloadReport} disabled={reportBusy}>
          {reportBusy ? <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" /> : null}
          {t("downloadReport")}
        </Button>
      </section>
    </div>
  );
}
