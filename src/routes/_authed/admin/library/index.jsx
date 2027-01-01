import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import PageHeader from "@/components/app/PageHeader";
import QueryError from "@/components/common/QueryError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  approveLibraryRevision,
  getLibraryRuns,
  getLibrarySettings,
  importLibraryArticles,
  listLibraryArticles,
  publishLibraryArticle,
  saveLibrarySettings,
  unpublishLibraryArticle,
} from "@/lib/fns/library";
import { REVIEWER_CREDENTIALS } from "@/lib/library/schema";
import { useLanguage } from "@/lib/language";

/**
 * The Care Library editor. Administrators only, and the server says so: every
 * function this page calls runs `requireAdmin` before it reads anything, so
 * this route being under `_authed/admin/` is convenience, not protection.
 */
export const Route = createFileRoute("/_authed/admin/library/")({
  head: () => ({ meta: [{ title: "Care Library — Demean" }, { name: "robots", content: "noindex" }] }),
  component: LibraryAdminPage,
});

const errorText = (error) => String(error?.message || error || "");

function ApproveForm({ slug, onDone }) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    reviewerName: "",
    reviewerCredential: REVIEWER_CREDENTIALS[0],
    reviewerAffiliation: "",
    notes: "",
    creditPublicly: false,
  });
  const approve = useMutation({ mutationFn: (data) => approveLibraryRevision({ data }), onSuccess: onDone });
  const field = (key) => ({ value: form[key], onChange: (event) => setForm((previous) => ({ ...previous, [key]: event.target.value })) });

  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-secondary/40 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        approve.mutate({ slug, ...form });
      }}
    >
      {/* The reviewer is a real person with a real credential. There is no
          option here that means "an editor read it". */}
      <p className="text-sm text-muted-foreground">{t("libAdminApproveIntro")}</p>
      <div>
        <Label htmlFor="reviewerName">{t("libAdminReviewerName")}</Label>
        <Input id="reviewerName" required maxLength={120} {...field("reviewerName")} />
      </div>
      <div>
        <Label htmlFor="reviewerCredential">{t("libAdminReviewerCredential")}</Label>
        <select
          id="reviewerCredential"
          className="mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          {...field("reviewerCredential")}
        >
          {REVIEWER_CREDENTIALS.map((credential) => (
            <option key={credential} value={credential}>
              {credential.replace(/-/g, " ")}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="reviewerAffiliation">{t("libAdminReviewerAffiliation")}</Label>
        <Input id="reviewerAffiliation" required maxLength={200} {...field("reviewerAffiliation")} />
      </div>
      <div>
        <Label htmlFor="reviewNotes">{t("libAdminReviewNotes")}</Label>
        <Textarea id="reviewNotes" rows={2} maxLength={2000} {...field("notes")} />
      </div>
      {/* Opt-in. A reviewer who does not want a public byline still gets
          recorded on the editorial record; the reader's copy carries no name. */}
      <label className="flex items-start gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          className="mt-1"
          checked={form.creditPublicly}
          onChange={(event) => setForm((previous) => ({ ...previous, creditPublicly: event.target.checked }))}
        />
        <span>{t("libAdminCreditReviewer")}</span>
      </label>
      {approve.isError ? <p className="text-sm text-destructive">{errorText(approve.error)}</p> : null}
      <Button type="submit" disabled={approve.isPending}>
        {t("libAdminRecordApproval")}
      </Button>
    </form>
  );
}

function ArticleRow({ article, onChanged }) {
  const { t } = useLanguage();
  const [approving, setApproving] = useState(false);
  const publish = useMutation({ mutationFn: (data) => publishLibraryArticle({ data }), onSuccess: onChanged });
  const unpublish = useMutation({ mutationFn: (data) => unpublishLibraryArticle({ data }), onSuccess: onChanged });

  return (
    <li className="border-b border-border/60 py-4 last:border-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium text-foreground">{article.title || article.slug}</span>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">{article.status}</span>
        <span className="text-xs text-muted-foreground">r{article.revision}</span>
        {article.approvalStale ? <span className="text-xs font-medium text-destructive">{t("libAdminApprovalStale")}</span> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Link
          to="/admin/library/preview/$slug"
          params={{ slug: article.slug }}
          className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-sm hover:border-primary/40"
        >
          {t("preview2")}
        </Link>
        {article.status !== "published" ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setApproving((open) => !open)}>
            {t("libAdminApprove")}
          </Button>
        ) : null}
        {article.status === "approved" ? (
          <Button type="button" size="sm" disabled={publish.isPending} onClick={() => publish.mutate({ slug: article.slug })}>
            {t("libAdminPublish")}
          </Button>
        ) : null}
        {article.status === "published" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unpublish.isPending}
            onClick={() => unpublish.mutate({ slug: article.slug, reason: "Withdrawn from the admin screen." })}
          >
            {t("withdraw")}
          </Button>
        ) : null}
      </div>
      {publish.isError ? <p className="mt-2 text-sm text-destructive">{errorText(publish.error)}</p> : null}
      {unpublish.isError ? <p className="mt-2 text-sm text-destructive">{errorText(unpublish.error)}</p> : null}
      {approving ? <ApproveForm slug={article.slug} onDone={() => { setApproving(false); onChanged(); }} /> : null}
    </li>
  );
}

function ImportPanel({ onChanged }) {
  const { t } = useLanguage();
  const [manifest, setManifest] = useState("");
  const [key, setKey] = useState("");
  const [parseError, setParseError] = useState("");
  const run = useMutation({ mutationFn: (data) => importLibraryArticles({ data }), onSuccess: onChanged });

  const submit = (event) => {
    event.preventDefault();
    setParseError("");
    let records = null;
    try {
      const parsed = JSON.parse(manifest);
      records = Array.isArray(parsed) ? parsed : parsed?.articles;
      if (!Array.isArray(records)) throw new Error("expected an array");
    } catch (error) {
      setParseError(`${t("libAdminManifestInvalid")} ${errorText(error)}`);
      return;
    }
    run.mutate({ idempotencyKey: key, records });
  };

  return (
    <form className="mt-4 space-y-3" onSubmit={submit}>
      {/* The same key twice is the same import. That is what makes a retry safe
          after a timeout nobody can tell apart from a failure. */}
      <p className="text-sm text-muted-foreground">{t("libAdminImportIntro")}</p>
      <div>
        <Label htmlFor="idempotencyKey">{t("libAdminImportKey")}</Label>
        <Input id="idempotencyKey" required minLength={8} maxLength={120} value={key} onChange={(event) => setKey(event.target.value)} />
      </div>
      <div>
        <Label htmlFor="manifest">{t("libAdminManifest")}</Label>
        <Textarea id="manifest" rows={8} required value={manifest} onChange={(event) => setManifest(event.target.value)} className="font-mono text-xs" />
      </div>
      {parseError ? <p className="text-sm text-destructive">{parseError}</p> : null}
      {run.isError ? <p className="text-sm text-destructive">{errorText(run.error)}</p> : null}
      {run.data ? (
        <p className="text-sm text-muted-foreground">
          {run.data.replayed ? t("libAdminImportReplayed") : t("libAdminImportDone")} {JSON.stringify(run.data.counts)}
        </p>
      ) : null}
      <Button type="submit" disabled={run.isPending}>
        {t("libAdminImport")}
      </Button>
    </form>
  );
}

function SchedulePanel() {
  const { t } = useLanguage();
  const client = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["library-settings"], queryFn: () => getLibrarySettings() });
  const save = useMutation({
    mutationFn: (payload) => saveLibrarySettings({ data: payload }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["library-settings"] }),
  });

  if (isLoading) return <Skeleton className="mt-4 h-24 w-full" />;

  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-muted-foreground">{t("libAdminScheduleIntro")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={data?.scheduledPublishingEnabled ? "outline" : "default"}
          disabled={save.isPending}
          onClick={() => save.mutate({ scheduledPublishingEnabled: !data?.scheduledPublishingEnabled, dailyPublishCap: data?.dailyPublishCap ?? 2 })}
        >
          {data?.scheduledPublishingEnabled ? t("libAdminSchedulePause") : t("libAdminScheduleEnable")}
        </Button>
        <span className="text-sm text-muted-foreground">
          {data?.scheduledPublishingEnabled ? t("libAdminScheduleOn") : t("libAdminScheduleOff")} · {t("libAdminScheduleCap")} {data?.dailyPublishCap ?? 2}
        </span>
      </div>
      {save.isError ? <p className="text-sm text-destructive">{errorText(save.error)}</p> : null}
    </div>
  );
}

function LibraryAdminPage() {
  const { t } = useLanguage();
  const client = useQueryClient();
  const articles = useQuery({ queryKey: ["library-articles"], queryFn: () => listLibraryArticles({ data: {} }) });
  const runs = useQuery({ queryKey: ["library-runs"], queryFn: () => getLibraryRuns() });
  const refresh = () => {
    client.invalidateQueries({ queryKey: ["library-articles"] });
    client.invalidateQueries({ queryKey: ["library-runs"] });
  };

  return (
    <div className="space-y-10">
      <PageHeader title={t("navResources")} description={t("libAdminIntro")} />

      <section>
        <h2 className="font-display text-xl text-foreground">{t("libAdminArticles")}</h2>
        {articles.isLoading ? <Skeleton className="mt-4 h-32 w-full" /> : null}
        {articles.isError ? <QueryError error={articles.error} onRetry={articles.refetch} /> : null}
        {articles.data ? (
          articles.data.articles.length ? (
            <ul className="mt-2">
              {articles.data.articles.map((article) => (
                <ArticleRow key={article.slug} article={article} onChanged={refresh} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">{t("libAdminNoArticles")}</p>
          )
        ) : null}
      </section>

      <section>
        <h2 className="font-display text-xl text-foreground">{t("libAdminImportHeading")}</h2>
        <ImportPanel onChanged={refresh} />
      </section>

      <section>
        <h2 className="font-display text-xl text-foreground">{t("libAdminScheduleHeading")}</h2>
        <SchedulePanel />
      </section>

      <section>
        <h2 className="font-display text-xl text-foreground">{t("libAdminRunsHeading")}</h2>
        {runs.data?.runs?.length ? (
          <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
            {runs.data.runs.map((run) => (
              <li key={run.id}>
                {run.kind} · {run.status} · {JSON.stringify(run.counts)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">{t("libAdminNoRuns")}</p>
        )}
      </section>
    </div>
  );
}
