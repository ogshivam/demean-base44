import { Button } from "@/components/ui/button";

export default function QueryError({ retry, message = "We could not load this information. Please try again." }) {
  return (
    <div role="alert" className="rounded-2xl border border-border bg-card p-5 text-foreground">
      <p>{message}</p>
      <Button type="button" variant="outline" className="mt-3" onClick={() => retry()}>Try again</Button>
    </div>
  );
}
