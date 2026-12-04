import { cn } from "@/lib/utils";

/**
 * A quiet announcement for screen readers, for states that are already shown on
 * screen: loading, saved, failed. It stays mounted so a change of text is
 * actually announced, and it never repeats what is visible next to it.
 */
export default function LiveStatus({ children, className }) {
  return (
    <p role="status" aria-live="polite" className={cn("sr-only", className)}>
      {children}
    </p>
  );
}