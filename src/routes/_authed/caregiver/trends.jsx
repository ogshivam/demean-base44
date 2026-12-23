import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, TrendingUp } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import WeekBars from "@/components/charts/WeekBars";
import TrendChart from "@/components/trends/TrendChart";
import WeekRow from "@/components/trends/WeekRow";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCareTrends } from "@/lib/fns/trends";
import QueryError from "@/components/common/QueryError";
import { useViewport } from "@/lib/useViewport";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/caregiver/trends")({
  head: () => ({ meta: [{ title: "Care trends — Demean" }] }),
  component: CareTrendsPage,
});

const WINDOWS = [7, 30, 90];

function CareTrendsPage() {
  const { t } = useLanguage();
  const [days, setDays] = useState(30);
  const { isPhone, ready } = useViewport();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["trends", days],
    queryFn: () => getCareTrends({ data: { days } }),
  });
  const who = data?.who || "The person you care for";

  if (isError) return <QueryError retry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("trends")}
        description={t("sixWeeksOfTheSameFew")}
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link to="/caregiver/engagement">
              <Activity className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("engagement")}
            </Link>
          </Button>
        }
      />

      <p className="rounded-2xl border border-border bg-secondary/40 px-5 py-4 text-base leading-relaxed text-muted-foreground">
        {t("countsNotAScore", { who })}
      </p>

      {/* Not yet in en.json: see docs/pending-keys-care.json (trendsWindowLabel,
          trendsWindowDays). Plain English here until that merges, so the
          literal-key coverage test does not fail on a key it cannot see yet. */}
      <div role="radiogroup" aria-label="Choose how many days to show" className="flex gap-2">
        {WINDOWS.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={days === option ? "default" : "outline"}
            className="min-h-11 rounded-full px-4"
            aria-pressed={days === option}
            onClick={() => setDays(option)}
          >
            {option} days
          </Button>
        ))}
      </div>

      {data?.available && Object.values(data.available).some((allowed) => allowed === false) ? (
        <p role="status" className="rounded-2xl border border-border bg-card px-5 py-4 text-sm leading-relaxed text-muted-foreground">
          {t("partOfThisIsHidden")}
        </p>
      ) : null}

      {isLoading ? (
        <>
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </>
      ) : data?.has_any ? (
        <>
          {/* One count at a time on a phone; all four side by side from tablet
              up. Same weeks, same numbers, read differently. */}
          {!ready || isPhone ? <WeekBars weeks={data.weeks} /> : <TrendChart weeks={data.weeks} />}

          <section className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("weekByWeek")}</h2>
              <p className="text-xs text-muted-foreground">{t("tapAWeekToSeeThe")}</p>
            </div>
            {data.weeks.map((week, index) => (
              <WeekRow key={week.start} week={week} isCurrent={index === 0} />
            ))}
          </section>
        </>
      ) : (
        <EmptyState
          icon={TrendingUp}
          title={t("notEnoughToShowYet")}
          body={t("whenRoutinesAreMarkedDoneOr")}
        />
      )}
    </div>
  );
}