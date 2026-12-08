import { useLanguage } from "@/lib/language";

/**
 * The shared "that did not load" state.
 *
 * Every screen that reads data shows this one, so it is worth it being plain:
 * what happened, and one button that tries again. A caller with better words
 * for its own screen can pass a message; the default is deliberately vague
 * because a server error is not the reader's fault and not their problem to
 * diagnose.
 */
export default function QueryError({ retry, message }) {
  const { t } = useLanguage();
  return (
    <div role="alert" className="rounded-2xl border border-border bg-card p-6">
      <p className="text-base leading-relaxed text-foreground">{message || t("couldNotLoad")}</p>
      <button
        type="button"
        className="mt-4 min-h-11 rounded-xl border border-border px-4 py-2 text-base"
        onClick={retry}
      >
        {t("retry")}
      </button>
    </div>
  );
}
