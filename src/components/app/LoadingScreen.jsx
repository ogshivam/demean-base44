import Brand from "@/components/Brand";

/** A quiet placeholder while the session resolves — never a spinner alone. */
export default function LoadingScreen({ label = "Opening your care space" }) {
  return (
    <div role="status" data-loading-screen className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6">
      <Brand size="md" asLink={false} />
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
        <span>{label}…</span>
      </div>
    </div>
  );
}