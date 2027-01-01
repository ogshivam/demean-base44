/**
 * The reader's view of the Care Library.
 *
 * Education-first writing about dementia, everyday care, family relationships
 * and caregiver wellbeing. Demean publishes it; Demean is not its subject. An
 * article mentions the app only where a reader would actually be helped by
 * knowing it exists, and never as the point of the piece.
 *
 * This module holds only constants a page renders: the category labels and the
 * organisations that are not us. Article text lives in
 * `LibraryPublishedArticle`, read through `src/lib/fns/library-read.js`, so
 * there is no article body in any client bundle at all — published or not.
 */
/**
 * Support that is not us, for a reader who needs more than an article.
 *
 * These are entry points, not citations: a helpline's own page where there is
 * one, an organisation's front door where the helpline lives behind a menu. The
 * rule that a *source* must link the exact evidence page is about checking a
 * claim, and it does not apply to "here is who to ring".
 */
export const SUPPORT_RESOURCES = [
  {
    name: "Alzheimer's Association 24/7 helpline (US)",
    url: "https://www.alz.org/help-support/resources/helpline",
    note: "Free, around the clock, in more than 200 languages.",
  },
  {
    name: "Alzheimer's Society (UK)",
    url: "https://www.alzheimers.org.uk/",
    note: "Guides, the Dementia Connect support line and local services.",
  },
  {
    name: "Alzheimer's and Related Disorders Society of India",
    url: "https://ardsi.org/",
    note: "Chapters, day care and caregiver support across India.",
  },
  {
    name: "Dementia India Alliance",
    url: "https://dementiaindiaalliance.org/",
    note: "Caregiver support groups and a national dementia helpline.",
  },
  {
    name: "Tele MANAS (India): 14416",
    url: "https://telemanas.mohfw.gov.in/home",
    note: "India's national tele mental health service, for a carer's own health.",
  },
  {
    name: "Emergency in India: 112",
    url: "https://112.gov.in/about-us",
    note: "The single emergency number. Counselling is not a substitute for it.",
  },
  {
    name: "NHS: dementia",
    url: "https://www.nhs.uk/conditions/dementia/",
    note: "Symptoms, diagnosis and what support is available in the UK.",
  },
  {
    name: "National Institute on Aging: caregiving",
    url: "https://www.nia.nih.gov/health/caregiving",
    note: "Plain-language guidance on the practical side of caring.",
  },
  {
    name: "World Health Organization: dementia",
    url: "https://www.who.int/news-room/fact-sheets/detail/dementia",
    note: "International figures and public-health guidance.",
  },
];

export const CATEGORY_LABELS = {
  "understanding-dementia": "Understanding dementia",
  "everyday-care": "Everyday care",
  "family-and-relationships": "Family and relationships",
  "caregiver-wellbeing": "Caregiver wellbeing",
};
