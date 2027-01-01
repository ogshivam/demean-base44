import { Link } from "@tanstack/react-router";
import Markdown from "react-markdown";
import Brand from "@/components/Brand";
import { SUPPORT_RESOURCES } from "@/lib/library/articles";
import { isRenderableImageSrc } from "@/lib/library/schema";
import { useLanguage } from "@/lib/language";

/**
 * The Care Library's reading frame.
 *
 * Deliberately not `MarketingShell`. That shell loads the advertising tag and
 * closes every page with "start a care space", and neither belongs on a page
 * somebody opened to read about their mother. This one carries a header, the
 * article, where to go next, and a quiet line saying who published it.
 *
 * Markdown is rendered by `react-markdown` with no `rehype-raw`, so raw HTML in
 * a body is inert; `schema.js` rejects a record containing any, so it should
 * never arrive in the first place. Two layers, because one of them is a
 * dependency's default and defaults change.
 */

/**
 * Every link and every picture a body can produce, checked here rather than
 * trusted from the record.
 *
 * `schema.js` rejects a body whose links or images are wrong, so nothing should
 * reach this point. It is checked again because the renderer is the last place
 * a bad URL can do anything, and because a validator is a thing that runs
 * earlier, not a thing that runs instead.
 */
const SAFE_LINK = /^(?:https:\/\/|mailto:|#|\/)/i;

const prose = (slug) => ({
  h2: ({ children }) => <h2 className="mt-10 font-display text-2xl leading-tight text-foreground">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-7 font-display text-xl leading-tight text-foreground">{children}</h3>,
  p: ({ children }) => <p className="mt-4 text-[1.0625rem] leading-[1.75] text-foreground/85">{children}</p>,
  ul: ({ children }) => <ul className="mt-4 list-disc space-y-2 pl-6 text-[1.0625rem] leading-[1.75] text-foreground/85">{children}</ul>,
  ol: ({ children }) => <ol className="mt-4 list-decimal space-y-2 pl-6 text-[1.0625rem] leading-[1.75] text-foreground/85">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  blockquote: ({ children }) => (
    <blockquote className="mt-5 border-l-2 border-accent/50 pl-5 text-[1.0625rem] leading-[1.75] text-muted-foreground">{children}</blockquote>
  ),
  // An article's links are its sources. They open where they say they open and
  // they are never followed for ranking.
  a: ({ href, children }) =>
    SAFE_LINK.test(String(href || "")) ? (
      <a href={href} rel="nofollow noopener" className="text-primary underline underline-offset-2 hover:no-underline">
        {children}
      </a>
    ) : (
      // Not a link any more, but the reader still gets the words.
      <span>{children}</span>
    ),
  // An inline picture must be an asset of this article. Anything else is
  // dropped: a missing illustration is a smaller problem than a remote host
  // learning who is reading about their mother's diagnosis.
  img: ({ src, alt }) =>
    isRenderableImageSrc(String(src || ""), slug) ? (
      <img src={src} alt={alt || ""} loading="lazy" decoding="async" className="mt-6 h-auto w-full rounded-2xl" />
    ) : null,
});

export function ArticleBody({ markdown, slug }) {
  return <Markdown components={prose(slug)}>{markdown}</Markdown>;
}

/** Organisations that are not us, for a reader who needs more than reading. */
export function SupportResources() {
  const { t } = useLanguage();
  return (
    <section className="mt-14 rounded-[1.5rem] bg-secondary/40 p-6">
      <h2 className="font-display text-xl leading-tight text-foreground">{t("libSupportHeading")}</h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{t("libSupportIntro")}</p>
      <ul className="mt-4 space-y-3 text-sm">
        {SUPPORT_RESOURCES.map((resource) => (
          <li key={resource.url}>
            <a href={resource.url} rel="nofollow noopener" className="font-medium text-primary hover:underline">
              {resource.name}
            </a>
            <span className="ml-2 text-muted-foreground">{resource.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function LibraryShell({ eyebrow, title, intro, children }) {
  const { t } = useLanguage();
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 gutter-safe py-4 sm:[--gutter:1.5rem] sm:py-7">
        <Brand />
        <nav aria-label={t("navResources")} className="flex items-center gap-4 text-sm">
          <Link to="/blog" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground lg:min-h-8">
            {t("navResources")}
          </Link>
          <Link to="/how-it-works" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground lg:min-h-8">
            {t("navHowItWorks")}
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-3xl gutter-safe pb-16 sm:[--gutter:1.5rem] sm:pb-20">
        <div className="pb-6 pt-2 sm:pb-8 sm:pt-4">
          <p className="text-[10px] uppercase tracking-[0.28em] text-accent">{eyebrow}</p>
          <h1 className="mt-3 font-display text-[2rem] leading-[1.15] text-foreground min-[375px]:text-[2.25rem] sm:mt-4 sm:text-[2.75rem]">{title}</h1>
          {intro ? <p className="mt-4 max-w-prose text-lg leading-relaxed text-muted-foreground">{intro}</p> : null}
        </div>

        {children}

        {/* The publisher line. Not a pitch: a reader is owed knowing who wrote
            what they are reading, and that is all this says. */}
        <footer className="mt-14 border-t border-border/70 pt-8 text-xs leading-relaxed text-muted-foreground">
          <p className="max-w-prose">{t("libPublisherNote")}</p>
          <p className="mt-2 max-w-prose">{t("libNotMedical")}</p>
          <nav className="mt-5 flex flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:gap-x-6">
            <Link to="/blog" className="inline-flex min-h-11 items-center hover:text-foreground lg:min-h-6">{t("navResources")}</Link>
            <Link to="/" className="inline-flex min-h-11 items-center hover:text-foreground lg:min-h-6">{t("homeLabel")}</Link>
            <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-foreground lg:min-h-6">{t("navPrivacy")}</Link>
            <Link to="/terms" className="inline-flex min-h-11 items-center hover:text-foreground lg:min-h-6">{t("navTerms")}</Link>
          </nav>
          <p className="mt-5 pb-safe">© Demean</p>
        </footer>
      </main>
    </div>
  );
}
