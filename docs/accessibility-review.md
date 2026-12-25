# Accessibility review — adaptive experience release

> **Updated by V3.2 (2026-12-25).** Contrast is no longer "not reviewed" on the public
> surface: it was measured, three failures were found (error text 4.45:1, footer 3.79:1,
> two placeholders) and fixed. Keyboard focus was walked on 11 public routes. The claim
> below that a grep for English literals "returns only route titles" was wrong: it covered
> three directories. A proper scan found 583 candidates in 110 files; 482 are fixed.
> Screen readers and every authenticated screen are still not reviewed. Current state:
> [v3.2-product-quality.md](v3.2-product-quality.md).

Date: 2026-12-24. Branch `release/adaptive-experience`.

Scope: the 12 public and auth routes that can be reached without signing in, plus the
shared components the rest of the app inherits (`AppShell`, `PatientShell`,
`ContributorShell`, `DialogContent`, `Button`). Authenticated screens are **not** reviewed —
see "Not reviewed" below.

## What this release changed, in accessibility terms

| Change | Why it matters |
| --- | --- |
| `DialogContent` is a bottom sheet below `sm`, with `max-h-[85dvh] overflow-y-auto` | A centred dialog taller than a phone screen used to clip its own buttons with no way to scroll to them |
| `pt-safe` / `pb-safe` / `px-safe` / `pb-nav` utilities, and `min-h-dvh` / `h-dvh` | Content no longer sits under the notch, the home indicator, or a fixed bottom nav |
| Patient bottom nav splits to two rows of three below 600px | The six items measured 421px of content in a 390px bar; "Help" was squeezed to 49px wide |
| Patient Home Display splits layout from 768px | Chrome was eating 240px of an 820px screen |
| `html, body { overflow-x: clip }` | Stops a single wide child turning every page into a sideways-scrolling page |
| Heading `h1 → h3` skip removed on `/` | A screen-reader user navigating by heading level no longer loses a level |
| Touch targets padded to 44px below `sm` on marketing headers, CTAs and standalone links | Measured 36–40px (buttons) and 16–20px (links) before the fix |

## Checked, by measurement

On `/`, `/features`, `/how-it-works`, `/for-families`, `/privacy`, `/terms`, `/login`,
`/register`, `/forgot-password`, `/reset-password`, `/unsubscribe`, `/oauth/consent`, at
390px and 1440px:

| Check | Result |
| --- | --- |
| Touch target ≥ 44 × 44 at 390px | Pass, with two deliberate exceptions (below) |
| `<img>` with no `alt` | None |
| Exactly one `<h1>` per page | Pass |
| Heading levels never skip | Pass (was failing on `/`) |
| Form field with no label, `aria-label` or `aria-labelledby` | None |
| `lang` on `<html>` | Present |
| Horizontal overflow at 320–2560 | None (12 viewports, see the regression report) |

**Deliberate exceptions.** "Create one" on `/login` and "Log in" on `/register` are links
inline inside a sentence, 20px tall. WCAG 2.5.8 exempts targets that are inline in a block
of text, and padding them would break the sentence they sit in. Left as is.

## Known gaps in copy

Fixed in this release (`84e966e` and the commit that follows it): the admin table headers (Person, Joined, Role, By,
When) and their placeholders (No name, Unknown), the contributor story form (Where?,
Add photographs, the photograph count, Uploading…) and the submission row labels were
hard-coded English in otherwise translated screens. So were the submission status badges,
the story form's two error messages, the provisioning form's three messages and the four
platform console tiles. 26 new keys per locale; 1351 keys in each of en/hi/mr.

A grep for capitalised English string literals across `src/components/contributor`,
`src/routes/_authed/admin` and `src/components/admin` now returns only route `head()`
titles, which are document titles rather than rendered copy.

## Not reviewed

- **Colour contrast.** No contrast measurement was run against the palette in any theme.
- **Screen readers.** No VoiceOver, TalkBack or NVDA pass.
- **Keyboard-only traversal.** Focus order and visible focus were not walked.
- **`prefers-reduced-motion`.** Not exercised.
- **Every authenticated route** (49 of 61). Nobody signed in during this release; the
  Base44 session does not survive a fresh browser launch, so the automated runs are
  always anonymous.
- **Hindi and Marathi copy quality.** 1325 keys per locale, machine-assisted, never read
  by a native speaker.

## Recommended next, in order

1. One signed-in pass per role (patient, caregiver, admin, contributor) at 390 / 768 / 1440,
   with the same overflow and tap-target scan. This is the single largest gap.
2. Contrast audit of the palette, both themes.
3. VoiceOver pass on `/patient/today` and `/patient/companion` — the two screens a person
   with dementia uses unaided.
4. Native-speaker review of `hi` and `mr`.
