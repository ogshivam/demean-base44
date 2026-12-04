# Demean — design language

The reference for every screen. Tokens live in `src/index.css`, their Tailwind
mapping in `tailwind.config.js`. Screens use the mapped classes and never a raw
colour, so the whole app re-skins from one file.

## Palette

| Role | Brand swatch | Token | Used for |
|---|---|---|---|
| Structure | `#1B3A6B` dark blue | `primary` | Headings, primary buttons, active navigation |
| Care | `#2E9F95` teal | `accent` | Actions that help, focus rings, quiet emphasis |
| Human | `#F6B26B` warm orange | `warm` | Warmth, reminders, the second half of the mark |
| Support | `#A78BFA` soft purple | `support` | Reassurance, "insight", non-urgent highlights |
| Success | `#34C759` green | `success` | Confirmed, done, saved |
| Alert | `#F87171` light red | `destructive` | Failures and anything irreversible |

Paper is `background` (a cool off-white), surfaces are `card` (white), rules are
`border`. Semantic tokens sit a shade deeper than the swatches above wherever
they carry text — the palette is unchanged, the ink stays readable. Every text
pairing is measured at ≥ 4.5:1 and every boundary and mark at ≥ 3:1, in standard,
dark and high-contrast mode.

**Settled:** blue and teal is the identity. A warm cream and sage direction
(`#FAF7F2` paper, `#345045` sage, `#C79975` warm) was considered and declined —
do not re-skin toward it, and do not mix its colours into a screen. Measured
pairings in the current tokens: body 14.4:1, muted helper 5.9:1, white on
primary 11.4:1, white on care accent 4.9:1, alert 5.2:1, high-contrast patient
theme 13.9–17.7:1.

**Rules**

- One accent action per screen. If two things compete, the second is `outline`.
- Never colour alone: pair a state with an icon or a word.
- No hex in JSX. No `bg-white`, `bg-black` or `text-[#…]` outside overlays on photos.

## Type

**Poppins**, one family, three roles — geometric, open and friendly, and it holds
up at the large sizes the patient screens use.

| Role | Token | Weight | Notes |
|---|---|---|---|
| Display | `font-display` | 600 | Screen titles, one per page, tracking −0.02em |
| Heading | `font-heading` | 600 | Section titles |
| Body | `font-body` | 400 | 1.5–1.6 line height, never below 15px |
| Caption | `text-muted-foreground` | 500 | Labels, meta, the tagline |

Scale by role, not by screen: a patient title is larger than a caregiver title
because it is read from further away, not because it is a different style.

## Shape and depth

- Radius: 16px (`--radius`), 12px for small controls. Pills for filters and tags.
- Shadows: `shadow-soft` for hover and resting cards, `shadow-lift` for the one
  panel a screen wants you to notice. Both are blue-tinted; never warm brown.
- Touch targets: 44px minimum, 56px+ on patient screens, with real space between.

## Voice

Calm, plain and specific. Second person, present tense, no exclamation marks, no
clinical or diagnostic claims, no "smart" language about the person. Name the
thing that happened ("Saved", "That didn't save — try again") rather than
describing the system. The product's promise is the tagline: *Remember • Connect
• Thrive* — memory first, people second, capability last.
