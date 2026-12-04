import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Download, Info } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import LoadingScreen from "@/components/app/LoadingScreen";
import PageHeader from "@/components/app/PageHeader";
import PatientShell from "@/components/app/PatientShell";
import ErasureSection from "@/components/data/ErasureSection";
import ExportSection from "@/components/data/ExportSection";
import { can, useCareSpace } from "@/lib/useCareSpace";

export const Route = createFileRoute("/_authed/data")({
  head: () => ({ meta: [{ title: "Your data — Demean" }] }),
  component: DataPage,
});

/**
 * One page, whichever seat the person is in: what they can take out, and how to
 * ask for what is theirs to be removed. It renders inside the shell that matches
 * their role rather than inventing a third one.
 */
function DataPage() {
  const { data, isLoading } = useCareSpace();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && data && !data.membership) navigate({ to: "/onboarding", replace: true });
  }, [data, isLoading, navigate]);

  if (isLoading || !data) return <LoadingScreen label="Opening your data" />;
  if (!data.membership) return <LoadingScreen label="Finding your place" />;

  const isPatient = data.membership.role === "patient";
  const canExport = can(data.membership, "export", "create");

  const content = (
    <div className="space-y-8">
      <PageHeader
        title="Your data"
        description="Take a copy of this care space with you, or ask for information that is yours to be removed. Neither is done silently."
      />

      {canExport ? (
        <ExportSection />
      ) : (
        <section className="rounded-3xl border border-border/70 bg-card p-6">
          <h2 className="flex items-center gap-2 font-display text-xl text-foreground">
            <Info className="h-5 w-5 text-primary" strokeWidth={1.7} aria-hidden="true" />
            Exporting is not part of your access
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Being able to see this care space does not include taking a copy of it. Only the owner, or
            someone the owner has given the data export permission to, can prepare an export.
          </p>
          <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
            <Download className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
            You can still ask the owner, and you can still make an erasure request below.
          </p>
        </section>
      )}

      <ErasureSection role={data.membership.role} />
    </div>
  );

  return isPatient ? (
    <PatientShell role={data.membership.role} spaces={data.spaces || []}>
      {content}
    </PatientShell>
  ) : (
    <AppShell membership={data.membership} user={data.user} spaces={data.spaces || []}>
      {content}
    </AppShell>
  );
}