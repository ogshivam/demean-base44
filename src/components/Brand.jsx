import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * The Demean mark: two figures leaning into each other — one calm blue, one
 * warm orange — meeting at a point with a small teal heart where they join.
 * It says what the app is for without a caption. The wordmark and tagline are
 * set in Poppins, the tagline quiet enough to step back.
 */
const SCALE = {
  sm: { mark: "h-7 w-7", name: "text-[15px]", tagline: "hidden" },
  md: { mark: "h-9 w-9", name: "text-lg", tagline: "block" },
  lg: { mark: "h-12 w-12", name: "text-2xl", tagline: "block" },
};

function Mark({ className, tone = "default" }) {
  const blue = tone === "sidebar" ? "hsl(var(--sidebar-foreground))" : "hsl(var(--brand-blue))";

  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
      {/* the two bodies, bowing outward and meeting at the base */}
      <path
        d="M15.6 15.1C11 18.5 8.6 23 10.4 27c1.6 3.4 5.6 5.6 9.6 7.2"
        style={{ stroke: blue }}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M24.4 15.1C29 18.5 31.4 23 29.6 27c-1.6 3.4-5.6 5.6-9.6 7.2"
        style={{ stroke: "hsl(var(--brand-warm))" }}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      {/* the two heads */}
      <circle cx="12.8" cy="12.4" r="4" style={{ fill: blue }} />
      <circle cx="27.2" cy="12.4" r="4" style={{ fill: "hsl(var(--brand-warm))" }} />
      {/* what they share */}
      <path
        d="M20 25.2c-2.4-2-3.8-3.1-3.8-4.7 0-1.3 1-2.2 2.2-2.2.8 0 1.3.4 1.6.9.3-.5.8-.9 1.6-.9 1.2 0 2.2.9 2.2 2.2 0 1.6-1.4 2.7-3.8 4.7Z"
        style={{ fill: "hsl(var(--brand-teal))" }}
      />
    </svg>
  );
}

export default function Brand({ to = "/", size = "md", className, asLink = true, tone = "default" }) {
  const scale = SCALE[size] ?? SCALE.md;

  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Mark className={scale.mark} tone={tone} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-heading font-semibold tracking-tight",
            scale.name,
            tone === "sidebar" ? "text-sidebar-foreground" : "text-primary",
          )}
        >
          Demean
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "mt-1 text-[0.5625rem] font-medium uppercase tracking-[0.16em]",
            tone === "sidebar" ? "text-sidebar-foreground/75" : "text-muted-foreground",
            scale.tagline,
          )}
        >
          Remember • Connect • Thrive
        </span>
      </span>
    </span>
  );

  if (!asLink) return content;

  return (
    <Link
      to={to}
      // min-h-11: at size="sm" the mark is 28px tall, so the link that carries
      // a patient back to Today was a 28px target on the screen they use most.
      className="inline-flex min-h-11 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      {content}
    </Link>
  );
}
