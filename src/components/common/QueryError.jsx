import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/language";
import { failureKind, retryWaitSeconds } from "@/lib/errorStatus";

const WORDS = {
  denied: "notSharedWithYou",
  limited: "busyForAMoment",
  unreachable: "noConnectionRightNow",
};

/**
 * The shared "that did not load" state.
 *
 * Every screen that reads data shows this one, so it is worth it being plain
 * about which of four things happened, because each needs something different
 * from the reader:
 *
 * - `denied`: not shared with them. No retry - it can never work - and a way
 *   back, with the owner named as the person to ask.
 * - `limited`: the service asked for a pause. The retry button waits out the
 *   pause, so pressing it cannot be what keeps the limit tripped.
 * - `unreachable`: no answer at all, which is the connection.
 * - `failed`: anything else. A caller with better words can pass `message`.
 */
export default function QueryError({ retry, message, error }) {
  const { t } = useLanguage();
  const kind = failureKind(error);
  const [wait, setWait] = useState(() => (kind === "limited" ? retryWaitSeconds(error) : 0));

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return (
    <div role="alert" data-query-error={kind} className="rounded-2xl border border-border bg-card p-6">
      <p className="text-base leading-relaxed text-foreground">
        {WORDS[kind] ? t(WORDS[kind]) : message || t("couldNotLoad")}
      </p>
      {kind === "denied" ? (
        <button
          type="button"
          className="mt-4 min-h-11 rounded-xl border border-border px-4 py-2 text-base"
          onClick={() => window.history.back()}
        >
          {t("goBackLabel")}
        </button>
      ) : (
        <button
          type="button"
          className="mt-4 min-h-11 rounded-xl border border-border px-4 py-2 text-base disabled:opacity-60"
          onClick={retry}
          disabled={wait > 0}
        >
          {wait > 0 ? t("retryInSeconds", { count: wait }) : t("retry")}
        </button>
      )}
    </div>
  );
}
