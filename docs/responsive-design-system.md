# Responsive design system

The rules every Demean screen is built to. Written for the people working on
the app — including future coding agents, who otherwise re-invent a different
set of breakpoints per feature.

## Layout ranges

| Name | Width | What it actually is | Design approach |
| --- | --- | --- | --- |
| `compact` | 320–374 | A small or old phone, one thumb | Essential actions only |
| `mobile` | 375–599 | The common phone | One column, touch first |
| `tablet` | 600–839 | A small tablet, or a phone in landscape | Adaptive panels, larger cards |
| `large` | 840–1199 | An iPad held in two hands | Dual pane, still touch first |
| `desktop` | 1200–1599 | A laptop with a pointer | Persistent navigation, context panels |
| `wide` | 1600+ | A monitor | Controlled widths; stop the text running away |

`useViewport()` (`src/lib/useViewport.js`) returns the current name plus
`isCompact` / `isPhone` / `isTablet` / `isDesktop` / `isLandscape`.

**Use Tailwind classes for arrangement. Use `useViewport()` only when the
structure differs** — a dialog that must be a sheet rather than a card, a table
that must become cards, a navigation bar that must become a rail. Those cannot
be written as class names on one tree.

The server renders at `mobile` and the first client render matches it, so this
hook never causes a hydration mismatch. If a structural swap would visibly jump,
gate it on `ready`.

## Device edges

Utilities in `src/index.css`:

| Class | Use |
| --- | --- |
| `pb-safe` / `pt-safe` / `px-safe` | Padding for notches and the home indicator |
| `pb-nav` | Content above a fixed bottom bar, home indicator included |
| `min-h-dvh` / `h-dvh` | Full height that accounts for collapsing browser chrome |

`vh` is wrong on a phone: the browser's own chrome collapses as you scroll and
`vh` ignores it, so a screen measured in `vh` hides its last control behind the
address bar. `dvh` is the fix, with a `vh` fallback for older engines.

`html, body { overflow-x: clip }` is set globally. A sideways scroll on a phone
in this app is always a defect — a card, a table or a long Devanagari label
wider than the screen — so the page no longer slides while the real fix is made.

## Touch targets and type

| | Patient | Caregiver and admin |
| --- | --- | --- |
| Body text | 18–22px | 16–18px |
| Primary action height | 56–64px | 44–48px |
| Secondary target | ≥48px | ≥44px |
| Page padding, phone | 16–20px | 16–20px |
| Page padding, tablet | 24–32px | 24–32px |
| Page padding, desktop | 32–48px | 32–48px |
| Reading width | 55–65 characters | 65–80 characters |

WCAG 2.2's target-size minimum is 24×24 CSS pixels. These are deliberately more
generous: the patient here may have a tremor, poor near vision, or be using the
app for the first time each day.

## What is not an acceptable fix

- Hiding real content to stop an overflow.
- Shrinking essential text below the sizes above.
- `overflow: hidden` on a container that holds content people need.
- Removing a feature on small screens that a role can reach on a large one.
- Hover-only interactions for anything essential.
- Icon-only controls for important patient actions.

## Language

Every string goes through `t()`. Hindi and Marathi labels run longer than
English — navigation labels, buttons and chips must be checked in all three, at
`compact` especially, where a six-item bar gives each item about 53px.

Parallel work must not edit `src/locales/*.json` at the same time: that is how
the V2 merge conflicts happened. New keys go into `docs/pending-keys-<area>.json`
with their English text, and one owner merges and translates them.
