import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { Image } from "@/components/ui/image";
import { Skeleton } from "@/components/ui/skeleton";
import LiveStatus from "@/components/patient/LiveStatus";
import { initials } from "@/lib/datetime";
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
            <li key={person.id} className="flex items-center gap-5 rounded-3xl border border-border bg-card px-6 py-5">
              {person.photo_url ? (
                <Image
                  src={person.photo_url}
                  alt={person.full_name}
                  className="h-16 w-16 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xl text-foreground">
                  {initials(person.full_name)}
                </span>
              )}
              <div className="min-w-0">
                <p className="break-words text-2xl font-medium text-foreground">{person.full_name}</p>
                <p className="mt-0.5 text-lg capitalize text-muted-foreground">
                  {person.relation || (person.role === "owner" ? "Family" : "Someone close")}
                </p>
              </div>
            </li>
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