/**
 * The Care Library's published snapshot, held in this repository.
 *
 * Education-first writing about dementia, everyday care, family relationships
 * and caregiver wellbeing. Demean publishes it; Demean is not its subject. An
 * article mentions the app only where a reader would actually be helped by
 * knowing it exists, and never as the point of the piece.
 *
 * It lives here rather than in a content entity because entities are created in
 * the Base44 builder and cannot be added from this repository (AGENTS.md). This
 * registry is therefore the published snapshot, and a commit is the act of
 * publishing. `docs/CARE_LIBRARY.md` sets out the entity schema to create when
 * the editorial side is built, and what changes in this file on that day —
 * `publishedArticles()` becomes a read of the published snapshot and nothing
 * else about the reader has to move.
 *
 * Every record is validated by schema.js before it can be read: a draft is
 * never public, and a record that fails validation is treated as absent.
 */
import { isPublishable, validateArticle } from "./schema.js";

/** Support that is not us, for a reader who needs more than an article. */
export const SUPPORT_RESOURCES = [
  { name: "Alzheimer's Society (UK)", url: "https://www.alzheimers.org.uk/", note: "Guides, a support line and local services." },
  { name: "Alzheimer's Association (US)", url: "https://www.alz.org/", note: "A 24/7 helpline and care-planning material." },
  { name: "Alzheimer's and Related Disorders Society of India", url: "https://ardsi.org/", note: "Chapters and caregiver support across India." },
  { name: "World Health Organization: dementia", url: "https://www.who.int/", note: "International guidance and public-health material." },
  { name: "National Institute on Aging (US)", url: "https://www.nia.nih.gov/", note: "Plain-language research summaries on ageing and dementia." },
];

export const CATEGORY_LABELS = {
  "understanding-dementia": "Understanding dementia",
  "everyday-care": "Everyday care",
  "family-and-relationships": "Family and relationships",
  "caregiver-wellbeing": "Caregiver wellbeing",
};

const ARTICLES = [
  {
    slug: "what-to-say-when-someone-asks-the-same-question",
    status: "published",
    category: "family-and-relationships",
    title: "What to say when someone asks the same question again",
    description:
      "A question repeated for the tenth time is usually about a feeling, not a fact. What tends to help, what tends not to, and why correcting rarely works.",
    author: "The Demean editorial team",
    publishedOn: "2027-01-01",
    readingMinutes: 6,
    related: ["a-day-that-makes-sense", "looking-after-the-person-who-is-looking-after-someone"],
    sources: [
      { name: "Alzheimer's Society — communicating and language", url: "https://www.alzheimers.org.uk/" },
      { name: "National Institute on Aging — communicating with a person with dementia", url: "https://www.nia.nih.gov/" },
    ],
    body: `"What time is the appointment?" Fifteen minutes ago you answered it. You answer again. Five minutes later, the same words, the same tone, as though the question is brand new — because to the person asking, it is.

## The question is rarely the question

Repetition is one of the most common things families notice, and one of the most wearing. It helps to know what is happening underneath it. When short-term memory will not hold a new fact, the fact does not get stored, so the worry that produced the question never gets answered. The person is not testing you. They are uneasy, and asking is what people do when they are uneasy.

That is why the content of the question matters less than its feeling. "What time is the appointment?" often means *am I going to be late, is somebody coming, am I all right here*. Answer the worry and the question frequently stops for longer than answering the fact ever did.

## What tends to help

**Answer briefly, then add reassurance.** "Two o'clock. I'll be driving you, and I've set a reminder." The second sentence is the one doing the work.

**Keep your answer the same each time.** A different phrasing invites the listener to notice the difference and start again. The same words are restful.

**Write it down where they will look.** A note by the chair, a whiteboard in the kitchen, a clock that shows the day as well as the time. Something they can check without asking another person turns a dependence into an answer they find themselves.

**Let the feeling lead.** If the asking has a worried edge, sit down. A person who is anxious and standing over a reply stays anxious.

## What tends not to help

**"I've already told you."** It cannot land as information, because the telling was not stored. What lands is the tone — that they have done something wrong. Many families describe this as the thing they most regret from the early months.

**Testing.** "Do you remember what I said?" puts someone in an exam they will fail, with the person they trust as the examiner.

**Long explanations.** More detail is more to hold. A short answer is kinder than a complete one.

**Arguing with a belief.** If someone says their mother is coming, "your mother died in 1994" is true and useless. Asking about her — what she was like, what she would have said — keeps the person company inside the thought instead of stranding them outside it.

## When it is relentless

Some days the same question arrives every few minutes and no answer touches it. That is usually a signal about something else: tiredness, pain, needing the lavatory, too much noise, too little light, or the late-afternoon restlessness many families come to recognise. Look at the room and the hour before you look for better words.

And say plainly that some days nothing works and you lose your patience. That is not a failure of character. It is what happens to a person doing something difficult without a break.

## What to take from this

The aim is not to stop the repetition. It is to make the asking and the answering cost both of you less. Short answers, the same each time, something written down, and attention to the feeling underneath.

If a change in how someone is asking — new distress, sudden confusion, a sharp change over days rather than months — looks different from the usual pattern, that is worth a conversation with their doctor. A sudden change can have a cause that is treatable, and this is not something to work out from an article.`,
  },
  {
    slug: "a-day-that-makes-sense",
    status: "published",
    category: "everyday-care",
    title: "Building a day that makes sense",
    description:
      "Routine is not about filling time. It is about lowering how much a person has to work out for themselves. How families build a day that holds.",
    author: "The Demean editorial team",
    publishedOn: "2027-01-01",
    readingMinutes: 7,
    related: ["what-to-say-when-someone-asks-the-same-question", "looking-after-the-person-who-is-looking-after-someone"],
    sources: [
      { name: "Alzheimer's Society — keeping active and involved", url: "https://www.alzheimers.org.uk/" },
      { name: "World Health Organization — dementia", url: "https://www.who.int/" },
    ],
    body: `A day with a shape is easier than a day without one. Not because being busy is good for anybody, but because every unstructured hour is an hour somebody has to work out for themselves — what now, what next, where is everyone — and that working out is exactly what has become expensive.

## Start from the day that already exists

The most common mistake is designing a better day instead of noticing the real one. For a week, write down only what happens: when they wake, when they are brightest, when they flag, when they get restless, what they reach for unprompted. A routine built on that is one they already half-live. A routine built on what a day *ought* to look like is something new to learn.

Most families find a pattern quickly. Mornings are often the clearest hours. The stretch after lunch is often the hardest. Late afternoon has a restlessness of its own that many carers learn to plan around rather than argue with.

## Anchor the day, do not fill it

Three or four fixed points carry a whole day: getting up, a main meal, something out of the chair, a settled evening. Everything between them can drift without the day losing its shape. A timetable with eleven entries is a timetable somebody will fail.

Put the hardest thing in the best hour. If washing is difficult, it belongs in the clearest part of the morning, not at the end of the afternoon when everything is harder for both of you.

## Keep the order, loosen the clock

What steadies someone is usually the sequence, not the minute: tea, then the radio, then a walk. Families who hold the order and let the times move find the day survives a late start. Families who hold the times find a delayed breakfast knocks over everything after it.

## Same place, same words

A routine lives in the room as much as the diary. The same chair, the cup in the same cupboard, the towel on the same hook. Saying the steps in the same order each time — "let's get your arm in first" — lets someone follow a shape they recognise rather than instructions they have to decode.

## Let them do what they can

There is a strong pull towards doing things for someone because it is quicker. It is quicker. It also narrows what they can still do, and most people feel that narrowing. Handing over the part of a job somebody manages — drying rather than washing, laying the table, folding — keeps the doing with them. A long task split into steps is often a task they can still finish.

## Expect to redraw it

A routine that worked in March may not work in September. That is not the routine failing; it is a changing condition. Reviewing it every few months, and after anything that disrupts it — an illness, a hospital stay, a move — is ordinary maintenance, not starting again.

## Where this stops

Routine helps with orientation and with how much effort a day costs. It does not treat dementia, and a well-built day is not a measure of how well anybody is doing. Nobody should read a disrupted week as something they did wrong. If sleep, appetite, continence or mood change sharply over days rather than months, that is a question for a doctor rather than a scheduling problem.`,
  },
  {
    slug: "looking-after-the-person-who-is-looking-after-someone",
    status: "published",
    category: "caregiver-wellbeing",
    title: "Looking after the person who is looking after someone",
    description:
      "Caring for a relative with dementia is work, and it is usually unshared. What carers say actually helps, and what to do before you are at the end of it.",
    author: "The Demean editorial team",
    publishedOn: "2027-01-01",
    readingMinutes: 6,
    related: ["a-day-that-makes-sense", "what-to-say-when-someone-asks-the-same-question"],
    sources: [
      { name: "Alzheimer's Association — caregiver health", url: "https://www.alz.org/" },
      { name: "National Institute on Aging — caregiving", url: "https://www.nia.nih.gov/" },
      { name: "ARDSI — caregiver support in India", url: "https://ardsi.org/" },
    ],
    body: `Most people caring for a relative with dementia did not decide to. It arrived, and they absorbed it, usually alongside a job and often alongside children. It is work. Naming it as work is not self-pity; it is the thing that makes asking for help possible.

## Name the tasks, not the role

"Helping out with Mum" hides about thirty jobs: medicines, appointments, laundry, money, meals, the phone calls, the nights. Relatives who say they want to help frequently mean it and have no idea what to offer.

Writing the list down changes the conversation. "Can you take Tuesday evenings" is answerable. "Can you help more" is not. The list also shows, often for the first time, how much sits with one person — which is usually a surprise to everyone except that person.

## Ask for something specific, to someone specific, for a fixed time

A request that names the job, the person and the end date is the one that gets taken up. "Would you phone her at seven on Wednesdays for the next month" is a thing somebody can say yes to. A standing offer to help, left open, rarely becomes anything.

## Rest before you need it

The most common pattern carers describe is carrying on until something breaks — their sleep, their health, their temper — and only then looking for respite. Breaks work better arranged in advance, small and regular, than as emergency cover. An afternoon a fortnight that is genuinely yours does more than a week off in a year.

## The feelings are not a character flaw

Carers report grief for someone still alive, resentment, guilt about the resentment, and relief that frightens them. These are ordinary, they are widely documented, and they are not a sign of loving somebody badly. They are quieter when they are said out loud to somebody who has been through the same thing — which is what carer groups are for, and part of why helplines exist.

## Keep one thing that is yours

One thing that is not caring: swimming, a choir, a friend you see, a morning in a garden. The first thing that goes is usually the thing that was holding you up.

## Know what exists before you need it

Most countries have more support than families find in time: carer's assessments and allowances, day services, sitting services, befriending, respite, and the helplines listed at the foot of this page. Finding out what your area has while things are steady is much easier than finding out during a crisis.

## If you are at the end of it

Exhaustion that does not lift with sleep, dread in the mornings, or thoughts of harming yourself are reasons to contact your own doctor about your own health, now, as a patient rather than as somebody's carer. That is not an article's job.`,
  },
  {
    // A synthetic record, kept as a draft on purpose. It exercises the draft
    // path end to end — it must never appear on the hub, in the sitemap or at
    // its own URL — and it gives the tests a valid record that is deliberately
    // not readable. It is not health content and must not be published.
    slug: "synthetic-demo-article-do-not-publish",
    status: "draft",
    category: "understanding-dementia",
    title: "Synthetic demo article, for testing only",
    description:
      "A placeholder record used by the Care Library tests. It is not health information, it carries no advice, and it must never be published.",
    author: "The Demean editorial team",
    publishedOn: "2027-01-01",
    readingMinutes: 1,
    sources: [{ name: "Demean engineering notes", url: "https://demean.online/" }],
    body: `This record exists so the tests have a valid draft to work with. It says nothing about dementia, care or health, and nothing here should be read as advice of any kind.

## Why it is here

The reader side of the Care Library must treat a draft as absent: it must not appear on the hub, in any category, in the related reading of another article, or in the sitemap, and its own URL must answer 404 rather than render it. A record that is valid in every respect except its status is the only way to test that the status is what is doing the work.

## What it is not

It is not a template for real articles, it is not sample copy, and it is not to be flipped to published. If this text is ever visible to a reader, something has gone wrong with the publication rules and the tests that guard them.`,
  },
];

/** Everything in the registry, valid or not. Only the tests and tooling need this. */
export const ALL_ARTICLES = ARTICLES;

/** What a reader may see: published, and passing validation. Newest first. */
export function publishedArticles() {
  return ARTICLES.filter(isPublishable).sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
}

/** One published article, or null. An unknown or draft slug is indistinguishable from absent. */
export function publishedArticle(slug) {
  return publishedArticles().find((article) => article.slug === slug) || null;
}

/** The published articles one article points at, in the order it named them. */
export function relatedArticles(article) {
  return (article?.related || []).map((slug) => publishedArticle(slug)).filter(Boolean);
}

/** Categories that actually hold something a reader can open. */
export function publishedCategories() {
  const live = publishedArticles();
  return Object.entries(CATEGORY_LABELS)
    .map(([key, label]) => ({ key, label, articles: live.filter((article) => article.category === key) }))
    .filter((group) => group.articles.length > 0);
}

/** The paths the indexing allowlist and the blog sitemap are both built from. */
export function publishedPaths() {
  return ["/blog", ...publishedArticles().map((article) => `/blog/${article.slug}`)];
}

/** Every problem in the registry, for the test that refuses to ship a broken record. */
export function registryProblems() {
  const problems = [];
  const seen = new Set();
  for (const article of ARTICLES) {
    for (const problem of validateArticle(article)) problems.push(`${article.slug}: ${problem}`);
    if (seen.has(article.slug)) problems.push(`${article.slug}: duplicate slug`);
    seen.add(article.slug);
    for (const slug of article.related || []) {
      if (!ARTICLES.some((entry) => entry.slug === slug)) problems.push(`${article.slug}: related slug "${slug}" does not exist`);
    }
  }
  return problems;
}
