import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Loader2, MailX } from "lucide-react";
import Brand from "@/components/Brand";

export const Route = createFileRoute("/unsubscribe")({
  head: () => ({
    meta: [
      { title: "Unsubscribe — Demean" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UnsubscribePage,
});

/**
 * The page every marketing email's unsubscribe link opens. Public and signed out:
 * the token arrives in the URL fragment, never in a query string or a form field.
 * The platform keeps the list of who unsubscribed (Emails tab) and skips them on
 * every marketing send, so nothing is stored here.
 */
function UnsubscribePage() {
  const [state, setState] = useState("working"); // working | done | invalid | error | preview
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const inPreview = window.self !== window.top || /^preview(-sandbox)?--/.test(location.hostname);
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");

    // No token in the editor preview: show the real page, but send nothing.
    if (!token) {
      setState(inPreview ? "preview" : "invalid");
      return;
    }

    let cancelled = false;
    setState("working");

    fetch("/api/app-emails/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((response) => {
        if (cancelled) return;
        if (response.ok) setState("done");
        else if (response.status === 400) setState("invalid");
        else setState("error");
      })
      .catch(() => {
        if (!cancelled) setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const content = {
    working: {
      icon: <Loader2 className="h-9 w-9 animate-spin text-accent" strokeWidth={1.8} aria-hidden="true" />,
      title: "One moment",
      body: "We're taking you off the list.",
    },
    done: {
      icon: <CheckCircle2 className="h-9 w-9 text-success" strokeWidth={1.8} aria-hidden="true" />,
      title: "You're unsubscribed",
      body: "We won't send you any more news or updates from Demean. Emails you need for your account — like receipts and password resets — will still arrive.",
    },
    preview: {
      icon: <CheckCircle2 className="h-9 w-9 text-success" strokeWidth={1.8} aria-hidden="true" />,
      title: "You're unsubscribed",
      body: "We won't send you any more news or updates from Demean. Emails you need for your account — like receipts and password resets — will still arrive.",
    },
    invalid: {
      icon: <MailX className="h-9 w-9 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />,
      title: "This link isn't valid",
      body: "This unsubscribe link has expired or was already used. If you're still getting emails you don't want, open the unsubscribe link in the most recent one.",
    },
    error: {
      icon: <AlertTriangle className="h-9 w-9 text-destructive" strokeWidth={1.8} aria-hidden="true" />,
      title: "We couldn't unsubscribe you",
      body: "Something went wrong on our side. Please try again — the link stays valid.",
    },
  }[state];

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-[max(1.25rem,env(safe-area-inset-left))] pb-[max(3rem,env(safe-area-inset-bottom))] pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex justify-center">
          <Brand asLink={false} size="lg" />
        </div>

        <section className="rounded-3xl border border-border bg-card px-5 py-8 text-center shadow-soft sm:px-7 sm:py-10">
          <div className="flex justify-center">{content.icon}</div>

          <div className="mt-5 flex items-center justify-center gap-2">
            <h1 className="font-display text-2xl leading-snug text-foreground">{content.title}</h1>
            {state === "preview" ? (
              <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Preview
              </span>
            ) : null}
          </div>

          <p className="mt-3 text-base leading-relaxed text-muted-foreground">{content.body}</p>

          {state === "error" ? (
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Try again
            </button>
          ) : null}
        </section>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          <Link to="/" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground sm:min-h-0">
            Back to Demean
          </Link>
        </p>
      </div>
    </main>
  );
}