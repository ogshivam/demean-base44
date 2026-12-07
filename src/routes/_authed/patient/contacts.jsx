import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Heart } from "lucide-react";
import HealthFacts from "@/components/patient/HealthFacts";
import HelpContactCard, { HomeAddressCard } from "@/components/patient/HelpContactCard";
import LiveStatus from "@/components/patient/LiveStatus";
import { Skeleton } from "@/components/ui/skeleton";
import { getHelpAndContacts } from "@/lib/fns/contacts";
import { formatDateShort } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/patient/contacts")({
  head: () => ({ meta: [{ title: "Help & contacts — Demean" }] }),
  component: PatientContactsPage,
});

function PatientContactsPage() {
  const { t, language } = useLanguage();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["help-contacts"],
    queryFn: () => getHelpAndContacts(),
  });

  const reviewed = data?.address_reviewed_at
    ? `${t("lastChecked")} ${formatDateShort(data.address_reviewed_at, language)}`
    : "";

  return (
    <div className="space-y-7 pt-2">
      <h1 className="font-display text-4xl leading-tight text-foreground">{t("helpContacts")}</h1>

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <LiveStatus>{t("loadingContacts")}</LiveStatus>
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-40 rounded-3xl" />
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-3xl border border-border bg-card px-6 py-8 text-center">
          <p className="text-lg text-foreground">{t("loadError")}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 min-h-12 rounded-xl bg-primary px-6 text-primary-foreground"
          >
            {t("retry")}
          </button>
        </div>
      ) : (
        <>
          <Link
            to="/patient/about"
            className="flex min-h-[5rem] items-center gap-4 rounded-3xl border border-border bg-card px-6 py-5 text-xl font-medium text-foreground shadow-soft transition-colors hover:border-primary/30"
          >
            <BookOpen className="h-7 w-7 text-primary" strokeWidth={1.6} aria-hidden="true" />
            {t("aboutMe")}
          </Link>

          <HomeAddressCard
            address={data?.home_address || ""}
            reviewedLabel={reviewed}
            emptyLabel={t("noAddress")}
          />

          {data?.other_addresses?.length ? (
            <section className="space-y-4">
              <h2 className="font-display text-2xl text-foreground">{t("places")}</h2>
              <ul className="space-y-3">
                {data.other_addresses.map((item) => (
                  <li key={item.id} className="rounded-3xl border border-border bg-card p-6 shadow-soft">
                    <p className="text-lg text-muted-foreground">{item.label}</p>
                    <p className="mt-2 whitespace-pre-line text-2xl leading-relaxed text-foreground">{item.address}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="space-y-4">
            <h2 className="font-display text-2xl text-foreground">{t("trustedContacts")}</h2>
            {data?.contacts?.length ? (
              <ul className="space-y-4">
                {data.contacts.map((contact) => (
                  <HelpContactCard key={contact.id} contact={contact} callLabel={t("call")} />
                ))}
              </ul>
            ) : (
              <div className="rounded-3xl border border-border bg-card px-6 py-12 text-center">
                <Heart className="mx-auto h-8 w-8 text-muted-foreground/50" strokeWidth={1.4} />
                <p className="mt-4 text-xl text-muted-foreground">{t("noContacts")}</p>
              </div>
            )}
          </section>

          <HealthFacts />

          <p className="text-base leading-relaxed text-muted-foreground">{t("contactsHelp")}</p>
        </>
      )}
    </div>
  );
}
