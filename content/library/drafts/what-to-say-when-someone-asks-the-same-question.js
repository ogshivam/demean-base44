/**
 * Draft. Not published, and not readable by anybody.
 *
 * Revision 2, rewritten against the source-checked editorial review of
 * 1 January 2027. The review's finding was that revision 1 overstated its
 * evidence: it told the reader that a repeated question is "usually about a
 * feeling", where the guidance says memory difficulty and anxiety are among the
 * possibilities. Certainty a source does not carry is the thing this library
 * most needs not to do, so the confident framing is gone throughout.
 *
 * Draft bodies live outside `src/` on purpose: nothing under `src/` imports
 * this directory, so unreviewed writing cannot reach a client bundle, the SSR
 * HTML, the hydration payload, the sitemap or an API response.
 *
 * No `approval` and no `reviewedOn`. A qualified reviewer has not read this,
 * and none is invented to unblock a release.
 */
export default {
  slug: "what-to-say-when-someone-asks-the-same-question",
  status: "in_review",
  category: "family-and-relationships",
  title: "What to say when someone asks the same question again",
  description:
    "When someone with dementia repeats a question, a familiar answer, reassurance or a simple reminder may help. Here are ways to respond with patience and respect.",
  author: "The Demean editorial team",
  revision: 2,
  publishedOn: "2027-01-08",
  readingMinutes: 5,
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
    {
      name: "Emergency Response Support System: about 112",
      url: "https://112.gov.in/about-us",
      publisher: "Ministry of Home Affairs, Government of India",
      retrievedOn: "2027-01-01",
    },
  ],
  claims: [
    {
      claim: "Repeating a question is a recognised symptom in dementia, and among its possible reasons are memory difficulty and anxiety. It is not always an expression of a feeling.",
      sourceUrl: "https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/repetitive-behaviour",
    },
    {
      claim: "Discomfort, an unmet physical need and the surrounding environment are among the things worth checking when questioning is persistent. They are possibilities to consider, not a diagnostic checklist.",
      sourceUrl: "https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/repetitive-behaviour",
    },
    {
      claim: "Sudden confusion has many possible causes, several of which need assessing and treating as soon as possible and some of which are life threatening; the advice is to get medical help immediately.",
      sourceUrl: "https://www.nhs.uk/conditions/confusion/",
    },
    {
      claim: "Becoming gradually more forgetful or confused is advised as a non-urgent reason to see a doctor.",
      sourceUrl: "https://www.nhs.uk/conditions/confusion/",
    },
    {
      claim: "112 is India's single emergency number, answered by the Emergency Response Support System. The page is rendered in the browser, so its text could not be read server-side and a reviewer should confirm the number on the page itself.",
      sourceUrl: "https://112.gov.in/about-us",
    },
  ],
  body: `"What time are we leaving?" You answered a few minutes ago. Now you hear the same question again. It may feel like the conversation is going in circles, but the person asking may not remember the earlier answer. Sometimes the question also expresses worry, or a need to feel secure.

You do not have to find the perfect reply. You can try a few simple approaches and notice what seems to help this person.

## Listen for what is behind the question

If someone keeps asking about an appointment, they may be concerned about being late, or wondering who will go with them. Start by answering the question itself. Then, if they seem worried, offer reassurance: "We leave at two. I'll be coming with you."

Repetition can have several causes, and not every question has an emotional explanation. A calm response is worth trying even when you do not know the reason.

## Make it easier to find an answer

Try a clear note on the fridge, a calendar, or a clock where the person usually looks. Use their preferred language and familiar wording. If a note is not useful to them, do not insist they use it. You can also offer an activity they enjoy, if a change of focus is what they want.

## Keep the conversation respectful

Give them time to respond. Try short sentences, an even tone and a familiar phrase. Avoid turning the exchange into a memory test, or repeatedly telling them that they have already asked.

If they say something that is not accurate, consider whether correcting it is necessary. A conversation about how they feel may be more helpful than an argument over the details. Do not ignore a concern that could involve immediate safety.

## Look at the person and the surroundings

If the questioning is unusually persistent, consider whether the person looks uncomfortable or needs something, and whether the room is overwhelming. They may be hungry, thirsty, tired, worried, or finding it difficult to communicate. These are possibilities to check, not a list that explains every case. If you cannot work out what is happening, or the pattern has changed, discuss it with a healthcare professional.

## When to seek medical help

**Immediately.** Get medical help straight away if someone becomes suddenly confused. Do not assume it is the dementia, and do not wait for a familiar routine to settle them. In India, call 112 in an emergency, or go for immediate medical assessment; in the UK this is A&E or 999.

**At an appointment.** Gradually increasing forgetfulness or confusion also deserves a medical appointment.

If you are uncertain which of the two you are looking at, seek medical advice rather than waiting.

You might lose patience sometimes. Arrange a break, or ask someone else to take over, if you can. The aim is a kinder interaction, not the elimination of every repeated question.

This article is general education. It is not a diagnosis and not a treatment plan for anybody in particular.`,
};
