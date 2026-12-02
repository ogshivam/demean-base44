import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * The Demean wordmark. A small leaf-shaped mark and the name in wide tracking —
 * quiet and steady rather than decorative.
 */
export default function Brand({ to = "/", size = "md", className, asLink = true }) {
  const scale = {
    sm: { mark: "h-6 w-6", text: "text-[13px]" },
    md: { mark: "h-8 w-8", text: "text-[15px]" },
    lg: { mark: "h-11 w-11", text: "text-xl" },
  }[size];

  const content = (
    <span className={cn("inline-flex items-center gap-2.5 text-foreground", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-primary/10 ring-1 ring-inset ring-primary/15",
          scale.mark,
        )}
      >
        <svg viewBox="0 0 24 24" className="h-1/2 w-1/2 text-primary" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21c0-5 3-9 8-10-1 5-4 8-8 10Z" />
          <path d="M12 21C12 16 9 12 4 11c1 5 4 8 8 10Z" />
          <path d="M12 21v-5" />
        </svg>
      </span>
      <span className={cn("font-display tracking-brand uppercase", scale.text)}>Demean</span>
    </span>
  );

  if (!asLink) return content;

  return (
    <Link to={to} className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background">
      {content}
    </Link>
  );
}