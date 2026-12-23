import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import Brand from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { acceptInvitation } from "@/lib/fns/access";
import { useLanguage } from "@/lib/language";

export const Route = createFileRoute("/_authed/accept-invitation")({
  head: () => ({ meta: [{ title: "Join a care space — Demean" }] }),
  validateSearch: (search) => ({
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  component: AcceptInvitationPage,
});

function AcceptInvitationPage() {
  const { t } = useLanguage();
  const { token } = Route.useSearch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const started = useRef(false);
  const [state, setState] = useState({ status: "idle", message: "" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    setState({ status: "working", message: "" });
    acceptInvitation({ data: { token } })
      .then(async (result) => {
        await queryClient.invalidateQueries();
        setState({ status: "done", message: "" });
        navigate({ to: result?.role === "contributor" ? "/contribute" : "/caregiver/dashboard", replace: true });
      })
      .catch((error) => {
        if (error?.status === 409 && attempt === 0) {
          started.current = false;
          setAttempt(1);
          return;
        }
        setState({
          status: "error",
          message: error?.message || "This invitation could not be accepted.",
        });
      });
  }, [token, queryClient, navigate, attempt]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto w-full max-w-3xl px-[max(1.25rem,env(safe-area-inset-left))] py-5 sm:px-6 sm:py-7">
        <Brand />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-[max(1.25rem,env(safe-area-inset-left))] pb-[max(4rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-24">
        <div className="rounded-3xl border border-border/70 bg-card p-6 text-center shadow-lift sm:p-8">
          {state.status === "error" ? (
            <>
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <h1 className="mt-5 font-display text-2xl text-foreground">{t("thisLinkCannotBeUsed")}</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{state.message}</p>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                Invitations expire after seven days and only work once, for the email address they were sent to. Ask the
                owner of the care space for a fresh one.
              </p>
              <div className="mt-6 grid gap-2">
                <Button className="h-12 rounded-full" onClick={() => { started.current = false; setAttempt((value) => value + 1); }}>{t("retry")}</Button>
                <Button asChild variant="ghost" className="h-12 rounded-full">
                  <Link to="/">{t("backToTheStart")}</Link>
                </Button>
              </div>
            </>
          ) : state.status === "done" ? (
            <>
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Check className="h-5 w-5" strokeWidth={2} />
              </span>
              <h1 className="mt-5 font-display text-2xl text-foreground">{t("youReIn")}</h1>
              <p className="mt-3 text-sm text-muted-foreground">Opening the care space…</p>
            </>
          ) : !token ? (
            <>
              <h1 className="font-display text-2xl text-foreground">{t("invitationNeeded")}</h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {t("thisPageNeedsAnInvitationLink")}
              </p>
            </>
          ) : (
            <>
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
              <h1 className="mt-5 font-display text-2xl text-foreground">{t("joiningTheCareSpace")}</h1>
              <p className="mt-3 text-sm text-muted-foreground">Checking your invitation…</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
