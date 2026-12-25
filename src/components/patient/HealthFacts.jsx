import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import HealthFactCard from "@/components/patient/HealthFactCard";
import { getHealthInfo } from "@/lib/fns/health";
import { useLanguage } from "@/lib/language";
import QueryError from "@/components/common/QueryError";

/**
 * The patient's health notes, shown inside their Help screen. A family that has
 * not granted this permission simply never sees the section — it is not an
 * error, so the read returns `allowed: false` instead of failing.
 */
export default function HealthFacts() {
  const { t } = useLanguage();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["health-facts"],
    queryFn: () => getHealthInfo(),
  });

  if (isError) return <QueryError error={error} retry={refetch} />;

  if (isLoading) return <Skeleton className="h-28 rounded-3xl" />;
  if (!data?.allowed) return null;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-2xl text-foreground">{t("myHealth")}</h2>
        <p className="mt-1 text-base leading-relaxed text-muted-foreground">{t("healthIntro")}</p>
      </div>

      {data.facts.length ? (
        <ul className="space-y-4">
          {data.facts.map((fact) => (
            <HealthFactCard key={fact.id} fact={fact} t={t} />
          ))}
        </ul>
      ) : (
        <div className="rounded-3xl border border-border bg-card px-6 py-10 text-center">
          <p className="text-xl text-muted-foreground">{t("noHealthFacts")}</p>
        </div>
      )}
    </section>
  );
}