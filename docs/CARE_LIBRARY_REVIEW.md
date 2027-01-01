# Clinician handoff: the three Care Library drafts

**Status: source-checked editorial revision, not clinical sign-off.** Revision 2
of each article was written against the evidence audit of 1 January 2027. No
reviewer, credential or sign-off date has been recorded on any of them, and none
will be invented.

The three files are in `content/library/drafts/`. They are `in_review`, they are
unreachable from any page, and `src/lib/library/schema.js` refuses to publish a
record with no approval.

## What revision 2 changed, and why

| Article | Removed | Reason |
| --- | --- | --- |
| Repetition | "a question repeated for the tenth time is usually about a feeling" | The guidance lists memory difficulty and anxiety among the possibilities. "Usually" is not in it. |
| Repetition | the physical-and-environmental list read as a checklist | It is a list of things worth checking, not a diagnostic sequence. |
| Everyday care | "what steadies someone is usually the sequence, not the minute" | Both the order and the time of day can matter; no source ranks them. |
| Everyday care | "if sleep, appetite, continence or mood change sharply … that is a question for a doctor rather than a scheduling problem" | Blanket reassurance that these are non-urgent. Replaced with "seek advice sooner if other symptoms concern you". |
| Everyday care | medication inside the flexible-timing advice | Prescribed timing is not a thing a family timetable moves. |
| Caregiver wellbeing | "carers report grief for someone still alive, resentment…" | Common, not universal. Now written as common. |
| Caregiver wellbeing | "an afternoon a fortnight does more than a week off in a year" | No source supports a duration or a frequency. Gone entirely. |
| All three | a single "ask a doctor" closing | Each now separates an immediate case from an appointment, and carries India's 112. |

Added: India's emergency number (112) in all three, Tele MANAS (14416) in the
caregiver article, and a line saying counselling is not a substitute for
emergency medical help.

## Sources, and how far each was verified

Every URL below was fetched on 1 January 2027. "Read" means the page's text was
read; "resolves" means the URL answered but the text could not be read.

| Source | Verified |
| --- | --- |
| NHS, sudden confusion (delirium) | **Read in full.** Its wording — get medical help immediately; gradual forgetfulness is non-urgent — is what the three closing sections are built on. |
| Alzheimer's Association, daily care plan | Resolves, 200, title matches. |
| NIA, bathing, dressing and grooming | Resolves, 200, title matches. The URL in the original brief was a 404; the live path has `/health/` in it. |
| NIA, taking care of yourself | Resolves, 200, title matches. |
| NIA, what is respite care | Resolves, 200, title matches. |
| Alzheimer's Society, repetitive behaviour | Returned 200 earlier on 1 January and 403 ("Just a moment…", a bot challenge) later the same day. The page exists; its text was not read. |
| Tele MANAS | Resolves, 200. **Rendered in the browser**, so no text could be read server-side. |
| 112.gov.in, about | Resolves, 200. **Rendered in the browser**, same limitation. |

### Proposed citations that were dropped

- **`alzheimers.org.uk/get-support/staying-independent/communicating`** — 403 on
  every attempt. Not cited: an unverified URL is not evidence.
- **MHA Emergency Response Support System page** — the documented path
  **redirects to the ministry's homepage**. `112.gov.in/about-us` is cited
  instead.
- **Dementia India Alliance support groups and national helpline** — both guessed
  paths returned 404 and the site is rendered in the browser, so no deep link
  could be confirmed. DIA appears in the support list by its homepage, which is
  allowed there: the evidence-page rule applies to citations, not to "here is who
  to contact".
- **WHO guidance for caregivers** — the caregiver page could not be confirmed;
  the verified dementia fact sheet does not support the claim it was cited for,
  so the citation was dropped rather than moved. The NIA pages carry it.

## Checklist for the reviewer

- [ ] Identity, current registration, scope of practice, and agreement to review.
- [ ] Read each of the three bodies, descriptions, `sources` and `claims` against
      the source text — including the four pages above that resolve but were not
      read, and the two Indian services whose numbers could not be confirmed
      server-side. **Check 112 and 14416 on the pages themselves.**
- [ ] Check the urgent-versus-appointment wording in each article, and that the
      Indian guidance is locally appropriate.
- [ ] Check that the writing treats the person with dementia with dignity.
- [ ] Record the sign-off in `/admin/library` against the revision shown there.
      The approval is bound to a hash of the exact text; any correction produces
      a new hash and needs reviewing again.
- [ ] Decide whether to be named publicly. The credit is opt-in — leave the box
      unticked and no name appears on the article.
- [ ] Before anything goes live: confirm the reader is entity-backed, that no
      draft or editorial metadata appears in the HTML or the hydration payload,
      and that unapproved content is `noindex`.

## Not to be done yet

The scheduler stays off. The second `Sitemap:` line is not added. No clinical
draft is published until a real reviewer has signed a real revision and a live
article has been verified.

Nonclinical work — a family contact sheet, a care-task handover, memory-story
interview prompts — can go ahead in parallel, checked by a human editor. It does
not travel through this gate, and the gate is not to be widened to let clinical
advice through it.
