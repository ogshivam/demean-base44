/**
 * Draft. Not published, and not readable by anybody.
 *
 * Draft bodies live outside `src/` on purpose: nothing under `src/` imports
 * this directory, so unreviewed writing cannot reach a client bundle, the SSR
 * HTML, the hydration payload, the sitemap or an API response. The build test
 * in `tests/care-library-bundle.test.js` is what keeps that true.
 *
 * Status is `in_review`, not `draft`: the writing is finished and it is waiting
 * for a qualified reviewer. It cannot become `approved` until a real reviewer
 * with a real credential has read it. Nobody invents one.
 */
export default {
  slug: "what-to-say-when-someone-asks-the-same-question",
  status: "in_review",
  category: "family-and-relationships",
  title: "What to say when someone asks the same question again",
  description:
    "A question repeated for the tenth time is usually about a feeling, not a fact. What tends to help, what tends not to, and why correcting rarely works.",
  author: "The Demean editorial team",
  revision: 1,
  publishedOn: "2027-01-08",
  readingMinutes: 6,
  related: ["a-day-that-makes-sense", "looking-after-the-person-who-is-looking-after-someone"],
  sources: [
    {
      name: "Repetitive behaviour",
      url: "https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/repetitive-behaviour",
      publisher: "Alzheimer's Society",
      retrievedOn: "2027-01-01",
    },
    {
      name: "Sudden confusion (delirium)",
      url: "https://www.nhs.uk/conditions/confusion/",
      publisher: "NHS",
      retrievedOn: "2027-01-01",
    },
  ],
  claims: [
    {
      claim: "Repeating a question or an action is a common symptom in dementia and often expresses an unmet need or feeling rather than a request for information.",
      sourceUrl: "https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/repetitive-behaviour",
    },
    {
      claim: "Unmet physical needs, discomfort and the surrounding environment can drive repetitive questioning.",
      sourceUrl: "https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/repetitive-behaviour",
    },
    {
      claim: "Sudden confusion has many possible causes, several of which need assessing and treating as soon as possible and can be life threatening; the advice is to get medical help immediately.",
      sourceUrl: "https://www.nhs.uk/conditions/confusion/",
    },
    {
      claim: "Becoming gradually more forgetful or confused is advised as a non-urgent reason to see a GP.",
      sourceUrl: "https://www.nhs.uk/conditions/confusion/",
    },
  ],
  body: `"What time is the appointment?" Fifteen minutes ago you answered it. You answer again. Five minutes later, the same words, the same tone, as though the question is brand new — because to the person asking, it is.

## The question is rarely the question

Repeating a question is a recognised symptom, and guidance on it starts from the same place: the repetition usually expresses a need or a feeling rather than a request for information. When short-term memory will not hold a new fact, the fact does not get stored, so the worry that produced the question never gets answered. The person is not testing you. They are uneasy, and asking is what people do when they are uneasy.

That is why the content of the question matters less than its feeling. "What time is the appointment?" often carries *am I going to be late, is somebody coming, am I all right here*. Answer the worry and the question frequently stops for longer than answering the fact ever did.

## What tends to help

**Answer briefly, then add reassurance.** "Two o'clock. I'll be driving you, and I've set a reminder." The second sentence is the one doing the work.

**Keep your answer the same each time.** A different phrasing invites the listener to notice the difference and start again. The same words are restful.

**Write it down where they will look.** A note by the chair, a whiteboard in the kitchen, a clock that shows the day as well as the time. Something they can check without asking another person turns a dependence into an answer they find themselves.

**Let the feeling lead.** If the asking has a worried edge, sit down. A person who is anxious and standing over a reply stays anxious.

## What tends not to help

**"I've already told you."** It cannot land as information, because the telling was not stored. What lands is the tone — that they have done something wrong.

**Testing.** "Do you remember what I said?" puts someone in an exam they will fail, with the person they trust as the examiner.

**Long explanations.** More detail is more to hold. A short answer is kinder than a complete one.

**Arguing with a belief.** If someone says their mother is coming, "your mother died in 1994" is true and useless. Asking about her — what she was like, what she would have said — keeps the person company inside the thought instead of stranding them outside it.

## When it is relentless

Some days the same question arrives every few minutes and no answer touches it. Guidance on repetitive behaviour points at the same short list of causes worth checking first: discomfort or pain, hunger or thirst, needing the lavatory, too much noise, too little light, or simply being tired. Look at the person and the room before you look for better words.

And say plainly that some days nothing works and you lose your patience. That is not a failure of character. It is what happens to a person doing something difficult without a break.

## What to take from this

The aim is not to stop the repetition. It is to make the asking and the answering cost both of you less. Short answers, the same each time, something written down, and attention to the feeling underneath.

## When to get medical help

These are two different situations and it matters which one you are in.

**Immediately.** If someone *suddenly* becomes confused, NHS advice is to get medical help straight away — A&E or 999 in the UK, your local emergency number elsewhere — because several of the causes need assessing and treating as soon as possible and some are life threatening. Do not wait to see whether the questioning settles, and do not drive yourself; call an ambulance or ask somebody to drive. Take a list of the person's medicines.

**At a routine appointment.** Becoming gradually more forgetful or confused over weeks and months is a non-urgent reason to see a GP. The questioning slowly becoming more frequent, or a new worry appearing in it, belongs in that conversation along with what you have already tried.

Nothing here is a substitute for that conversation, and none of it is a diagnosis.`,
};
