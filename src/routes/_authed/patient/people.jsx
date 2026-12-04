import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import PersonCard from "@/components/patient/PersonCard";
import LiveStatus from "@/components/patient/LiveStatus";
import { Skeleton } from "@/components/ui/skeleton";
import { listCircle } from "@/lib/fns/access";

export const Route = createFileRoute("/_authed/patient/people")({
  head: () => ({ meta: [{ title: "My people — Demean" }] }),
  component: PatientPeoplePage,
});

function PatientPeoplePage() {
  const { data, isLoading } = useQuery({ queryKey: ["circle"], queryFn: () => listCircle() });

  return (
    <div className="space-y-7 pt-2">
      <h1 className="font-display text-4xl leading-tight text-foreground">My people</h1>

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <LiveStatus>Opening your people.</LiveStatus>
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
      ) : data?.length ? (
        <ul className="space-y-4">
          {data.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </ul>
      ) : (
        <div className="rounded-3xl border border-border bg-card px-6 py-12 text-center">
          <Heart className="mx-auto h-8 w-8 text-muted-foreground/50" strokeWidth={1.4} />
          <p className="mt-4 text-xl text-muted-foreground">Nobody has been added yet.</p>
        </div>
      )}
    </div>
  );
}