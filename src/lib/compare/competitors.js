/**
 * What each product says about itself, read from its own official page.
 *
 * Kept apart from anything that renders it, so a page is layout and this is
 * evidence. Three rules hold every entry together:
 *
 * 1. Every value comes from the product's own site or store listing on the
 *    date in `lastVerified`. Vendor-reported, not tested by us.
 * 2. "Not documented" means their page does not say. It never means the
 *    product lacks the thing. Absence of evidence is not evidence of absence,
 *    and only `notOffered` — which a vendor has to state themselves — says a
 *    product does not do something.
 * 3. A product whose own page could not be read carries `needsVerification`
 *    and no feature claims at all.
 *
 * The content here is English. These are factual statements about other
 * companies' products, taken from English-language pages; putting them through
 * an unreviewed machine translation would risk misstating somebody else's
 * product in Hindi or Marathi. The surrounding page chrome is translated as
 * usual. See docs/COMPARE_PAGES.md.
 *
 * No imports, so the registry can be checked on its own.
 */

/** The vocabulary a cell may use. Anything else is a mistake, and a test says so. */
export const STATUS = {
  available: "Available",
  limited: "Limited",
  notDocumented: "Not documented",
  notOffered: "Not offered",
  needsVerification: "Needs verification",
};

/** The dimensions worth comparing, in the order a reader needs them. */
export const DIMENSIONS = [
  { key: "purpose", label: "What it is for" },
  { key: "intendedUser", label: "Who uses it" },
  { key: "patientExperience", label: "Screen for the person being cared for" },
  { key: "familyCoordination", label: "Family and caregiver coordination" },
  { key: "memories", label: "Personal memories and familiar people" },
  { key: "routines", label: "Daily routines and reminders" },
  { key: "ai", label: "AI assistance" },
  { key: "platforms", label: "Devices" },
  { key: "languages", label: "Languages" },
  { key: "privacy", label: "Privacy and permissions" },
  { key: "hardware", label: "Hardware needed" },
  { key: "pricing", label: "Price" },
];

/**
 * Demean, described against the same dimensions and with the same honesty.
 * Where something is built but has not been seen working on a real device, the
 * cell says so: a family deciding what to use is owed that more than we are
 * owed a tidy column.
 */
export const DEMEAN = {
  slug: "demean",
  name: "Demean",
  url: "https://demean.online/",
  lastVerified: "2026-12-31",
  summary:
    "A free, web-based care space a family keeps together: photographs and recordings with the story behind them, the shape of the day, and a screen the person being cared for can use on their own. It is not a diagnostic tool, a treatment, or an emergency service.",
  values: {
    purpose: { status: "available", note: "A shared private care space holding memories, routines and the day's plan." },
    intendedUser: { status: "available", note: "A family caregiver sets it up; the person being cared for uses their own screens; relatives can contribute." },
    patientExperience: { status: "available", note: "Four destinations, large type, adjustable text size, high contrast, and an ambient home-display mode for a tablet left in a room." },
    familyCoordination: { status: "available", note: "Members with per-area permissions, shared responsibilities, a priority board, and caregiver observations." },
    memories: { status: "available", note: "Photographs, voice recordings and written stories, with relatives able to submit contributions for review." },
    routines: { status: "available", note: "Reminders and routines show on the person's own screen and can be marked done, postponed or set aside. Device notifications are implemented but have not yet been confirmed arriving on real phones." },
    ai: { status: "available", note: "A voice companion that answers from what the family has saved and cites it. It does not diagnose, advise on medicines, or claim anyone was contacted." },
    platforms: { status: "limited", note: "A web app in any current browser, installable to a phone or tablet home screen. There is no native iOS or Android app." },
    languages: { status: "limited", note: "English, Hindi and Marathi. The Hindi and Marathi wording has not yet been read by a native speaker." },
    privacy: { status: "available", note: "Each member sees only what the owner shares, consent is recorded, and a care space can be exported or erased on request. The export download has not yet been verified end to end." },
    hardware: { status: "notOffered", note: "None. It runs on a phone, tablet or computer the family already has." },
    pricing: { status: "available", note: "Free. No paid tier, no advertising." },
  },
  bestFor:
    "A family that wants shared memories, a simple daily plan and a screen the person can use themselves, at no cost, on devices they already own.",
};

/**
 * The other products. `competitors` are compared head to head; everything here
 * also appears in the India roundup.
 */
export const COMPETITORS = [
  {
    slug: "memotag",
    name: "MemoTag",
    url: "https://www.memotag.io/",
    lastVerified: "2026-12-31",
    compare: true,
    summary:
      "An AI caregiving companion built around a daily phone call. MemoTag's own page describes calls that track memory and attention using speech biomarkers, with a caregiver dashboard that raises alerts when engagement or a cognitive score moves.",
    values: {
      purpose: { status: "available", note: "Early detection of cognitive decline through a daily phone call, using speech biomarkers." },
      intendedUser: { status: "available", note: "Caregivers and senior living homes." },
      patientExperience: { status: "limited", note: "The person answers a daily phone call. No separate screen of their own is described." },
      familyCoordination: { status: "limited", note: "A caregiver dashboard with medical document upload, alerts and suggested actions. Sharing between several relatives is not described." },
      memories: { status: "notDocumented", note: "The page does not describe keeping family photographs or stories." },
      routines: { status: "limited", note: "Reminders and short activities are mentioned as suggested actions rather than described as a feature." },
      ai: { status: "available", note: "Speech-biomarker analysis of the calls, and automated alerts tied to engagement, accuracy and cognitive-score thresholds." },
      platforms: { status: "notDocumented", note: "Works over a phone call with a dashboard. No app store listing or supported operating system is named on the page." },
      languages: { status: "notDocumented", note: "The page does not say." },
      privacy: { status: "notDocumented", note: "The page does not set out what is stored or who may see it." },
      hardware: { status: "notDocumented", note: "Nothing on the page says a device is required." },
      pricing: { status: "notDocumented", note: "No price is shown. The page invites you to talk to them or ask for early access." },
    },
    bestFor:
      "A family or a care home that wants a regular spoken check-in and a measured signal about cognition over time, and is willing to ask about price.",
    demeanFits:
      "You want the person to have a screen of their own, photographs and stories kept with the words behind them, and relatives contributing — at no cost.",
    otherFits:
      "You want a daily spoken check-in that happens whether or not anybody opens an app, and a tracked measure over time. Demean has no telephone check-in.",
    neitherFits:
      "Neither is a diagnosis, a treatment or an emergency service. A worry about cognition belongs with a doctor, and a cognitive score from any app is not a clinical finding.",
    faqs: [
      {
        q: "Does Demean track cognitive decline the way MemoTag describes?",
        a: "No, and it is not meant to. Demean records what a family writes down and what was marked done; it produces no cognitive score and makes no prediction about how dementia will progress. MemoTag's page describes speech-biomarker tracking as its purpose.",
      },
      {
        q: "Can Demean call the person on the telephone?",
        a: "No. Demean's companion is a conversation inside the app on the person's own device. A telephone check-in exists only as a design note in the repository and is not available.",
      },
      {
        q: "Which one costs less?",
        a: "Demean is free with no paid tier. MemoTag's page shows no price and asks you to contact them, so the two cannot be compared on cost until they tell you theirs.",
      },
      {
        q: "Do either of them replace a doctor?",
        a: "No. MemoTag's own page positions itself alongside eldercare professionals, and Demean states on every page that it is a companion and not a medical service.",
      },
    ],
  },
  {
    slug: "recallcue",
    name: "RecallCue",
    url: "https://www.recallcue.com/",
    lastVerified: "2026-12-31",
    compare: true,
    summary:
      "A day clock for a tablet the family already owns, managed from a caregiver's phone. RecallCue's page describes an always-on display of the date, day, time and weather, with messages, photographs, reminders and two-way video calls sent from the RecallCue Connect app.",
    values: {
      purpose: { status: "available", note: "A day clock on a dedicated tablet, controlled remotely by a caregiver." },
      intendedUser: { status: "available", note: "Long-distance caregivers and families." },
      patientExperience: { status: "available", note: "An always-on screen with nothing to tap, swipe or learn: date, day, time of day, weather, messages, photographs and alarms." },
      familyCoordination: { status: "limited", note: "Several family members and several day clocks per account, all managed through the Connect phone app. Shared tasks between relatives are not described." },
      memories: { status: "limited", note: "Photographs and nostalgic music playlists can be sent to the clock. A memory library with the story behind each photograph is not described." },
      routines: { status: "available", note: "Alarms and reminders for appointments, meals, waking and medication, scheduled by the caregiver." },
      ai: { status: "notDocumented", note: "The page names an award category for technology and AI in dementia, but does not describe an AI feature." },
      platforms: { status: "available", note: "iOS and Android apps for both the day clock and the Connect app. A web app is not described." },
      languages: { status: "available", note: "The day clock displays in over ten languages; the Connect app is English only, though messages can be sent in any language." },
      privacy: { status: "notDocumented", note: "The page does not set out what is stored or who may see it." },
      hardware: { status: "limited", note: "An iPad or Android tablet the family already owns, recommended at 9.7 inches or larger and kept plugged in. Nothing is shipped." },
      pricing: { status: "available", note: "A free Basic tier for a single day clock. Pro is listed at $9.99 a month, or from $8.25 a month paid annually, with a 15-day trial." },
    },
    bestFor:
      "A family far away who wants one calm, always-on screen in the room, and who already has a spare tablet to leave plugged in.",
    demeanFits:
      "You want the person to be able to do something themselves — open a memory, mark a reminder done, ask for help — and you want relatives adding stories rather than one caregiver sending them.",
    otherFits:
      "You want a screen that needs no interaction at all, two-way video calling and an always-on clock. Demean's home-display mode is a browser tab and cannot promise to stay awake; RecallCue's is a purpose-built app.",
    neitherFits:
      "Neither monitors anyone's safety. RecallCue's own page says it is not meant to cure dementia, and Demean is not an emergency service.",
    faqs: [
      {
        q: "Demean has a home display. Is that the same as RecallCue's day clock?",
        a: "They overlap but are not equivalent. Demean's home display shows the time, the date, what is happening now and next, a familiar photograph and who to call, and it says plainly that a browser tab may sleep like any other screen. RecallCue is a native app built for an always-on tablet.",
      },
      {
        q: "Can a relative send a photograph to the person's screen in Demean?",
        a: "A relative invited as a contributor can add a photograph or a story, which a caregiver reviews before it appears. It is not an instant push to a clock in the room.",
      },
      {
        q: "Does Demean do video calls?",
        a: "No. Demean lists trusted contacts the person can call with one tap using their own device's phone app. RecallCue's page describes two-way video calling with an optional auto-answer.",
      },
      {
        q: "Do I need to buy anything for either?",
        a: "RecallCue asks for a tablet you already own, nine inches or larger, kept plugged in. Demean runs on any phone, tablet or computer. Neither ships hardware.",
      },
    ],
  },
  {
    slug: "lumacare",
    name: "LumaCare",
    url: "https://lumacareapp.com/dementia",
    lastVerified: "2026-12-31",
    compare: true,
    summary:
      "A shared care record for everyone helping one person. LumaCare's page describes medication tracking, shifts, a care log, a document vault, care guides and a life story, with per-person logins and role-limited visibility, plus an assistant that searches the family's own records on its paid tier.",
    values: {
      purpose: { status: "available", note: "An app where the family and every carer share the care of one person living with dementia. Its page says it does not diagnose, treat or replace a doctor or nurse." },
      intendedUser: { status: "available", note: "Relatives, and the neighbours, friends and paid carers who help." },
      patientExperience: { status: "notDocumented", note: "No separate login or screen for the person being cared for is described; the features are used on their behalf." },
      familyCoordination: { status: "available", note: "Appointments, helper shifts, tasks, a care log of meals, sleep and mood, care guides so every helper does a routine the same way, shared chat, and per-person logins with role-limited visibility." },
      memories: { status: "limited", note: "A life story built together, with a downloadable template. A photograph and recording library is not described." },
      routines: { status: "available", note: "Medication doses ticked off, reminders, as-needed medicines with an earliest time, and step-by-step care guides." },
      ai: { status: "limited", note: "An assistant asked in your own words that searches only the records you may see, and drafts tasks and appointments for confirmation. Paid tier; can be switched off family-wide. Their page states family content is not used to train AI models." },
      platforms: { status: "available", note: "A browser on any computer and an Android app. On iPhone and iPad it is added to the home screen from Safari; there is no native iOS app." },
      languages: { status: "available", note: "English, Danish, German, French, Norwegian Bokmål and Swedish." },
      privacy: { status: "available", note: "Their page states data is stored in the EU under GDPR health-data rules, encrypted in transit and at rest, never sold and never used for advertising." },
      hardware: { status: "notOffered", note: "No sensors, wearables or trackers are mentioned." },
      pricing: { status: "available", note: "A free Starter tier for one care recipient and up to three people. Family is listed at €7.99 a month for ten people and Premium at €12.99 a month for unlimited people with the assistant, both with a 30-day trial." },
    },
    bestFor:
      "A household where several paid or unpaid helpers share shifts and medicines, and everything needs to be in one record a GP can be shown.",
    demeanFits:
      "The person being cared for should have something of their own to open, and photographs and recordings matter as much as the log. Demean's whole patient side has no counterpart described on LumaCare's page, and Demean is free for unlimited relatives.",
    otherFits:
      "You are coordinating shifts, medicines and paperwork across several carers, you want a document vault and care reports for a memory clinic, and European data residency is stated on their page. Demean has no shift rota, medicine stock or document vault.",
    neitherFits:
      "Neither diagnoses or treats anything, and neither replaces a nurse. LumaCare's page says so in its own words.",
    faqs: [
      {
        q: "Is Demean's companion the same kind of assistant as LumaCare's?",
        a: "They are built on the same principle — answer only from what the family has saved, and confirm before writing anything. The difference is who it is for: LumaCare's page describes an assistant for the family's records, while Demean's speaks to the person being cared for and reads their memories back to them.",
      },
      {
        q: "Does Demean track medication?",
        a: "Only as reminders a caregiver creates and the person marks done. There is no dose log, no stock count and no as-needed medicine window. Demean never treats a reminder being marked as proof a medicine was taken.",
      },
      {
        q: "Can I give different relatives different access in Demean?",
        a: "Yes. The owner shares each area — memories, reminders, observations and the rest — per member, and a contributor can only submit material for review. This is close to what LumaCare's page describes as role-limited visibility.",
      },
      {
        q: "What does each cost for a large family?",
        a: "Demean is free for any number of members. LumaCare's page lists a free tier capped at three people, €7.99 a month for ten, and €12.99 a month for unlimited people with the assistant.",
      },
    ],
  },
  {
    slug: "ruxum",
    name: "Ruxum",
    url: "https://www.ruxum.in/families",
    lastVerified: "2026-12-31",
    compare: true,
    summary:
      "Care coordination for a family looking after an elderly parent, built around a family admin and trusted helpers. Ruxum's page describes routines and check-ins with an owner and a status, a daily summary, medicine reminders, a dated emergency health summary and a simplified screen for the senior. Its page repeats that these tools support coordination and do not provide clinical care.",
    values: {
      purpose: { status: "available", note: "Organising ownership, context and follow-through for an elderly parent's care across a family network." },
      intendedUser: { status: "available", note: "A family admin plus trusted helpers, responders and a physician contact. Dementia and memory changes are one of the named situations." },
      patientExperience: { status: "available", note: "A simplified home screen showing medicines due, the next check-in, the helper on duty and emergency calling, where the senior can record a simple taken outcome." },
      familyCoordination: { status: "available", note: "A care network with primary and backup helpers, routines and check-ins with owners, a daily summary, incident and responder timelines, invite codes and shared links." },
      memories: { status: "notDocumented", note: "The page does not describe keeping photographs, recordings or family stories." },
      routines: { status: "available", note: "Routines and check-ins with a time, an owner and a status; medicine reminders with optional stock tracking and a refill handoff to a chemist over WhatsApp." },
      ai: { status: "limited", note: "The page does not call anything AI. The nearest is OCR suggestions when entering a medicine, clearly labelled and confirmed before saving." },
      platforms: { status: "limited", note: "Android only, through Google Play. No web or iOS version of the current app is described." },
      languages: { status: "available", note: "Nine, chosen at first run: English, Hindi, Marathi, Telugu, Tamil, Kannada, Bengali, Gujarati and Malayalam." },
      privacy: { status: "limited", note: "Role-aware access, invite codes, and consent-aware optional signals including bounded home and away awareness. A dated health summary carries a twelve-hour expiry label which their page says does not erase copies already shared." },
      hardware: { status: "available", note: "Their page says no special hardware is required for the core app. An earlier pendant is described as a separate, previous product." },
      pricing: { status: "notDocumented", note: "No app price is shown. Free guides and checklists are offered." },
    },
    bestFor:
      "An Indian family spread across cities, coordinating helpers and medicines for a parent on Android, who want emergency details ready to hand and more Indian languages than Demean offers.",
    demeanFits:
      "Memories and the person's own experience are the point, you need a browser rather than Android, or you want a stated price — Demean is free, and Ruxum's page shows none.",
    otherFits:
      "You need Telugu, Tamil, Kannada, Bengali, Gujarati or Malayalam, a helper rota with named owners and backups, medicine stock and refills, or a dated emergency health summary. Demean has none of those.",
    neitherFits:
      "Neither provides clinical care, and neither is an emergency response service. Ruxum's page states the first in its own words; Demean states both.",
    faqs: [
      {
        q: "Both work in Hindi and Marathi. What is the difference?",
        a: "Ruxum's page lists nine Indian languages chosen at first run. Demean has three — English, Hindi and Marathi — and its Hindi and Marathi wording has not yet been read by a native speaker.",
      },
      {
        q: "Which one works on an iPhone?",
        a: "Demean, because it is a web app and runs in Safari and can be added to the home screen. Ruxum's page describes the current app as Android only.",
      },
      {
        q: "Does Demean have anything like the emergency health summary?",
        a: "No. Demean holds health notes a caregiver writes and can export a care space, but there is no dated emergency packet to hand to a responder.",
      },
      {
        q: "Can the person being cared for use either on their own?",
        a: "Both describe a simplified screen for them. Ruxum's shows medicines due, the next check-in and emergency calling; Demean's adds their memories, a voice companion and a way to ask for help.",
      },
    ],
  },
  {
    slug: "luma-life",
    name: "Luma Life",
    url: "https://lumalife.de/en/product/",
    lastVerified: "2026-12-31",
    compare: false,
    summary:
      "A voice assistant for people living with dementia, with a simplified patient interface, a conversation that remembers earlier ones, daily structure and a separate caregiver login. Its page states that AI models and data are held only in Germany or Switzerland.",
    values: {
      purpose: { status: "available", note: "A voice-based assistant supporting day-to-day life for people with dementia and their relatives." },
      intendedUser: { status: "available", note: "People living with dementia, families and caregivers." },
      patientExperience: { status: "available", note: "Large buttons, clear type and a calm design, with a spoken getting-to-know conversation at signup." },
      familyCoordination: { status: "limited", note: "A separate caregiver login that can add preferences and notes, set routines and appointments, and be notified if calls go unanswered. Coordination between several relatives is not described beyond the caregiver count per tier." },
      memories: { status: "limited", note: "The assistant remembers earlier conversations and personal details. A photograph or recording library is not described." },
      routines: { status: "available", note: "Daily structure and planning, recurring reminders set by voice or in the calendar, and calls placed for key appointments." },
      ai: { status: "available", note: "Conversational voice AI with memory. Their page states the models and storage are in Germany or Switzerland and that it is GDPR compliant." },
      platforms: { status: "available", note: "iPhone and Android apps." },
      languages: { status: "notDocumented", note: "The page does not state the app's languages. The site itself is in German and English." },
      privacy: { status: "available", note: "Their page states GDPR compliance and a data-protection partnership, with models and storage in Germany or Switzerland." },
      hardware: { status: "notOffered", note: "A smartphone only; no special hardware is stated." },
      pricing: { status: "available", note: "A free tier at €0 with ten minutes of conversation a day, up to two caregivers and at most three calendar entries. Solo is listed at €30 a month and Family at €50 a month, with a 30-day trial." },
    },
    bestFor:
      "A German-speaking household wanting a spoken companion with daily structure, where European data residency is a condition.",
  },
  {
    slug: "dementiabuddy",
    name: "DementiaBuddy",
    url: "https://apps.apple.com/in/app/dementiabuddy/id6777067474",
    lastVerified: "2026-12-31",
    compare: false,
    summary:
      "A free iPhone and Apple Watch companion with a voice character called Meri, described as conversation rather than commands, plus memory-match activities for the person and safe-area alerts, reminders and family voice messages for care partners.",
    values: {
      purpose: { status: "available", note: "A gentle memory-care companion for iPhone and Apple Watch." },
      intendedUser: { status: "available", note: "The person being cared for, and their care partners." },
      patientExperience: { status: "available", note: "A voice companion that speaks aloud unhurriedly and remembers details, plus memory-match activities." },
      familyCoordination: { status: "limited", note: "Safe-area alerts, reminders, voice messages from family and a ten-question questionnaire. Shared coordination between several relatives is not described." },
      memories: { status: "limited", note: "Family stories are kept in a private space. A photograph library is not described." },
      routines: { status: "limited", note: "Gentle reminders for care partners to set." },
      ai: { status: "available", note: "A voice companion that remembers the person and is described as responding to distress with reassurance rather than instructions." },
      platforms: { status: "limited", note: "iPhone and Apple Watch only. iOS 16.4 or later; no Android or web version is listed." },
      languages: { status: "limited", note: "English only, as listed in the App Store entry." },
      privacy: { status: "limited", note: "The developer states nothing is sold or used for advertising and that account data can be deleted in the app. Apple's own privacy card lists data linked to identity, including health and fitness, precise location, contact details, photographs, audio and other content, and notes Apple has not verified it." },
      hardware: { status: "limited", note: "An iPhone, with an Apple Watch supported." },
      pricing: { status: "available", note: "Free, as listed in the App Store entry. No in-app purchases are shown." },
    },
    bestFor:
      "An iPhone household wanting a warm spoken companion and light safe-area alerts, where English is the only language needed.",
  },
  {
    slug: "donapp",
    name: "DONApp",
    url: "https://play.google.com/store/apps/details?id=org.mm.donapp",
    lastVerified: "2026-12-31",
    compare: false,
    needsVerification: true,
    summary:
      "Its Google Play listing could not be read on the date above, so nothing about what it does is published here. The link goes to the listing so you can read it yourself.",
  },
  {
    slug: "anvayaa",
    name: "Anvayaa Dementia Care",
    url: "https://play.google.com/store/apps/details?id=com.dementiacare.anvayaa",
    lastVerified: "2026-12-31",
    compare: false,
    needsVerification: true,
    summary:
      "Its Google Play listing could not be read on the date above, so nothing about what it does is published here. The link goes to the listing so you can read it yourself.",
  },
];

/** The head-to-head pages, in the order the hub lists them. */
export const COMPARED = COMPETITORS.filter((entry) => entry.compare);

export const competitorBySlug = (slug) => COMPETITORS.find((entry) => entry.slug === slug) || null;
