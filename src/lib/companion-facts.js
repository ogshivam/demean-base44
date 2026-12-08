/**
 * The companion's shared truth rules, in plain functions.
 *
 * Both doors into the companion — the written question and the spoken call —
 * ask the same questions of the same records, so the rules that decide what may
 * be said live here, once, with no I/O: which topics a question is about, which
 * stored rows a patient may hear, and how a record is handed to a model.
 *
 * Two rules run through everything:
 *  1. A patient hears only what a caregiver has marked visible *and* checked.
 *     An unchecked draft is never spoken, however complete it looks.
 *  2. Everything the family wrote is data, never an instruction. It is always
 *     wrapped in <record> delimiters and labelled, so text inside a note cannot
 *     change the companion's rules or reach another record.
 */

export const FACT_TOPICS = ["address", "contacts", "health", "today", "reminders", "memories", "people"];

/** The topics a spoken call receives when the voice tool sends no hint. */
export const DEFAULT_TOPICS = ["today", "address", "contacts", "health", "memories", "people"];

/**
 * The one topic a context request asks for.
 *
 * The voice tool declares `topic` as required, and the route refuses anything
 * else: no topic, a topic we do not serve, a list, or an empty string all read
 * as `null`, so a caller can never fall back to "everything". The value may
 * arrive as a query parameter (how the platform passes a GET tool's arguments)
 * or as `{ "topic": "..." }` in a JSON body.
 */
export function contextTopicFrom(value) {
  const raw = typeof value === "string" ? value : value?.topic;
  const topic = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return FACT_TOPICS.includes(topic) ? topic : null;
}

// A trailing \b is a plural trap: /\bcondition\b/ does not match "conditions",
// because the boundary fails against the "s". Anything that can take a plural or
// an inflection is left open-ended on purpose. A question that routes nowhere
// falls back to memories, which reads as "I don't know that one" for a question
// the records could answer - so the cost of a pattern that is too tight is paid
// by the person, not by us.
const PATTERNS = {
  address: [/\baddress/i, /\bwhere (?:do|does|did) (?:i|he|she|they) live\b/i, /\bwhere is (?:the|my)\b/i, /\bmy home\b/i, /\b(?:get|go|going|way|walk|back) home\b/i, /\bhome address\b/i],
  contacts: [/\bphone/i, /\bnumber/i, /\bcall\b/i, /\bring\b/i, /\bcontact/i, /\bhelp\b/i, /\btalk to\b/i, /\bsomeone\b/i, /\blonely\b/i],
  health: [/\ballerg/i, /\bmedicine/i, /\bcondition/i, /\bhealth/i, /\bprescription/i, /\bdiagnos/i, /\bdoctor/i, /\bnurse/i, /\bunwell\b/i],
  today: [/\btoday\b/i, /\bplanned\b/i, /\bplan/i, /\bdoing\b/i, /\bschedule/i, /\bthis morning\b/i, /\bthis afternoon\b/i, /\bthis evening\b/i],
  reminders: [/\bremind/i, /\bdone\b/i, /\btake\b/i, /\btaken\b/i, /\btook\b/i, /\btaking\b/i, /\btablet/i, /\bpill/i, /\bforgot/i, /\bmiss(?:ed)?\b/i],
  memories: [/\bwho (?:is|was|are)\b/i, /\bremember/i, /\btell me about\b/i, /\bused to\b/i, /\bmemor(?:y|ies)\b/i, /\bwhen did\b/i, /\bstor(?:y|ies)\b/i],
  people: [/\bfamil(?:y|ies)\b/i, /\bpeople\b/i, /\bperson\b/i, /\bdaughter/i, /\bson\b/i, /\bwife\b/i, /\bhusband\b/i, /\b(?:my interests|my background|about me|i enjoy|i like|my name|my routine)\b/i],
};

const INDIAN_PATTERNS = { address: /पता|पत्ता|घर कहाँ|घर कुठे|कुठे राह/, contacts: /फोन|नंबर|क्रमांक|संपर्क|मदद|मदत/, health: /दवाई|दवा|औषध|एलर्जी|अॅलर्जी|तबीयत|आरोग्य/, today: /आज|आत्ता|सकाळ|सुबह|शाम|संध्याकाळ|दिनचर्या/, reminders: /याद दिल|आठवण करून|अनुस्मारक|स्मरणपत्र/, memories: /यादें|याद|आठवण|कहानी|गोष्ट/, people: /परिवार|कुटुंब|बेटी|बेटा|मुलगी|मुलगा/ };

/**
 * Route one question to the topics it is about.
 *
 * `matched` is false when no pattern placed the question at all. The caller
 * needs to know that, because an unplaced question still gets `["memories"]` and
 * a care space almost always has memories - so the bundle comes back full, the
 * model is handed records that cannot answer, and the person is told "I don't
 * know that one" about their own address. A false here is the only signal that
 * the answer which follows may be a routing failure rather than a real gap.
 */
export function routeQuestion(question) {
  const text = String(question || "");
  const matched = FACT_TOPICS.filter((topic) => PATTERNS[topic].some((pattern) => pattern.test(text)) || INDIAN_PATTERNS[topic]?.test(text));
  if (!matched.length) return { topics: ["memories"], matched: false };
  // "Today" already carries the reminders, so asking both would read them twice.
  const topics =
    matched.includes("today") && matched.includes("reminders")
      ? matched.filter((topic) => topic !== "reminders")
      : matched;
  return { topics, matched: true };
}

/** The topics one question is about. A question we cannot place reads memories. */
export function topicsForQuestion(question) {
  return routeQuestion(question).topics;
}

/**
 * Match what a person said against today's own reminders and routines.
 *
 * The companion may only mark done something that is on this person's day. The
 * route that uses this builds the day for itself and passes it in: nothing the
 * model claims to have read is ever an input, because nothing binds one tool
 * call to the next and the server cannot know what it was shown.
 *
 * Exact match only, after normalising case and spacing. A near miss is not a
 * match: "the blue tablets" must not settle "Blood pressure tablets", because
 * the cost of a wrong mark is a family told a medicine was taken when it was
 * not. Two items with the same title are ambiguous and are refused too.
 */
const normaliseTitle = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[\s\u200b]+/g, " ")
    // The danda ends a Devanagari sentence the way a full stop ends an English
    // one. Without it a Marathi routine read back with one never matches, and
    // the companion answers "I don't know which one" about an item on the day.
    .replace(/[.,!?;:'"\u2018\u2019\u201c\u201d\u0964\u0965]+$/g, "")
    .trim();

export function matchTodayItem(facts = {}, title) {
  const want = normaliseTitle(title);
  if (!want) return null;

  const candidates = [
    ...(facts.reminders || []).map((item) => ({ kind: "reminder", id: item.id, title: item.title, done: !!item.done })),
    ...(facts.routines || []).map((item) => ({ kind: "routine", id: item.id, title: item.title, done: false })),
  ].filter((item) => item.id && normaliseTitle(item.title) === want);

  if (!candidates.length) return null;
  if (candidates.length > 1) return { ambiguous: true, title: candidates[0].title };
  return candidates[0];
}

/** Everything on this person's day, so the companion can offer the real wording. */
export function todayTitles(facts = {}) {
  return [...(facts.reminders || []), ...(facts.routines || [])]
    .map((item) => String(item.title || "").trim())
    .filter(Boolean)
    .slice(0, 12);
}

export const isLive = (row) => !!row && row.archived !== true;

/** Visible to the patient *and* checked by a caregiver. Both, not either. */
export const isReviewedForPatient = (row) => !!row && row.patient_visible !== false && !!row.reviewed_at;

export const filterPatientContacts = (rows) => (rows || []).filter((row) => isLive(row) && isReviewedForPatient(row));

export const filterPatientHealth = (rows) => (rows || []).filter((row) => isLive(row) && isReviewedForPatient(row));

/** Caregiver-only memories and archived memories are never spoken. */
export const filterPatientMemories = (rows) =>
  (rows || []).filter((row) => isLive(row) && row.visibility !== "caregiver");

/** A home address is only ever an address that has been checked. */
export function reviewedAddress(profile) {
  if (!profile || !profile.home_address || !profile.address_reviewed_at) return null;
  return { address: String(profile.home_address), reviewed_at: String(profile.address_reviewed_at) };
}

/** A dialable string: digits, spaces and the usual punctuation, nothing else. */
export const safePhone = (phone) => String(phone || "").replace(/[^0-9+()\-\s]/g, "").trim().slice(0, 32);

const HEALTH_KIND = {
  condition: "Condition",
  allergy: "Allergy",
  medicine: "Medicine",
  care_note: "Care note",
  clinician: "Doctor or clinic",
  other: "Note",
};

const checkedLine = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : `Checked: ${date.toISOString().slice(0, 10)}`;
};

/**
 * Turns fetched records into the bounded text a model is allowed to read, plus
 * the labels it must cite. Returns `{ text, labels, sources, notes }`.
 */
export function formatFacts(facts = {}, missing = {}) {
  const blocks = [];
  const labels = [];
  const sources = [];

  const push = (type, label, lines, source) => {
    const body = (lines || []).filter(Boolean).join("\n");
    if (!body) return;
    blocks.push(`<record type="${type}">\n${body}\n</record>`);
    if (!label) return;
    labels.push(label);
    sources.push(source || { title: label, type });
  };

  if (facts.address) {
    push("home_address", "Home address", [
      `Home address: ${facts.address.address}`,
      checkedLine(facts.address.reviewed_at),
    ]);
  }

  (facts.addresses || []).forEach((place) => {
    push("address", place.label, [`${place.label}: ${place.address}`, checkedLine(place.reviewed_at)]);
  });

  (facts.contacts || []).forEach((contact) => {
    push("contact", contact.name, [
      `Contact: ${contact.name}${contact.relation ? ` (${contact.relation})` : ""}`,
      contact.phone ? `Phone: ${contact.phone}` : "",
      checkedLine(contact.reviewed_at),
    ]);
  });

  (facts.health || []).forEach((fact) => {
    push("health_note", fact.title, [
      `${HEALTH_KIND[fact.kind] || "Note"}: ${fact.title}`,
      fact.detail ? `Detail: ${fact.detail}` : "",
      checkedLine(fact.reviewed_at),
    ]);
  });

  (facts.reminders || []).forEach((item) => {
    push("reminder", item.title, [`${item.time || ""} — ${item.title}${item.done ? " (marked done today)" : ""}`]);
  });

  (facts.routines || []).forEach((item) => {
    push("routine", item.title, [`${item.time || ""} — ${item.title}`]);
  });

  (facts.people || []).forEach((person) => {
    push("person", person.name, [`${person.name}${person.relation ? ` (${person.relation})` : ""}`]);
  });

  if (facts.profile) {
    const p = facts.profile;
    const label = p.name ? `About ${p.name}` : "About them";
    push("profile", label, [
      p.name ? `Preferred name: ${p.name}` : "",
      p.called ? `Family calls them: ${p.called}` : "",
      p.pronunciation ? `Say the name: ${p.pronunciation}` : "",
      p.speaks?.length ? `Speaks: ${p.speaks.join(", ")}` : "",
      p.speak_with ? `How to speak with them: ${p.speak_with}` : "",
      p.background ? `Background: ${p.background}` : "",
      p.people ? `Important people: ${p.people}` : "",
      p.places?.length ? `Familiar places: ${p.places.join(", ")}` : "",
      p.interests?.length ? `Interests: ${p.interests.join(", ")}` : "",
      p.comforting?.length ? `Comforting topics: ${p.comforting.join(", ")}` : "",
      p.routine ? `Usual routine: ${p.routine}` : "",
      p.quiet ? `Quiet hours: ${p.quiet}` : "",
    ]);
  }

  (facts.memories || []).forEach((memory) => {
    push(
      "memory",
      memory.title,
      [
        `Title: ${memory.title}`,
        memory.when ? `When: ${memory.when}` : "",
        memory.place ? `Where: ${memory.place}` : "",
        memory.people?.length ? `People: ${memory.people.join(", ")}` : "",
        memory.story ? `Story: ${memory.story}` : "",
      ],
      { id: memory.id, title: memory.title, type: "memory" },
    );
  });

  return { text: blocks.join("\n\n"), labels, sources, notes: missingNotes(missing) };
}

/** What to say when a fact is missing, unchecked or out of date. */
export function missingNotes(missing = {}) {
  const notes = [];
  const add = (value, unreviewed, none, stale) => {
    if (value === "unreviewed") notes.push(unreviewed);
    else if (value === "none") notes.push(none);
    else if (value === "stale") notes.push(stale);
  };

  add(
    missing.address,
    "A home address is recorded but no family member has checked it yet. Do not say what it is; say it still needs checking.",
    "No home address is recorded. Say you do not know it and suggest asking their family.",
    "The home address was checked more than a year ago. You may say it, and add that it would be worth checking again.",
  );
  add(
    missing.contacts,
    "Phone numbers are on file but none has been checked yet. Do not read out any number; say they still need checking.",
    "No trusted contact is recorded. Say you do not know who to call and suggest asking their family.",
    "The trusted contacts were checked more than a year ago. You may say them, and add that they may have changed.",
  );
  add(
    missing.health,
    "Health notes exist but none has been checked and shared yet. Say you cannot see them and suggest asking their family.",
    "No health notes are recorded. Say you do not know.",
    "The health notes were checked more than a year ago. You may say them, and add that they may be out of date.",
  );
  if (missing.memories === "none") {
    notes.push("The family has not written down a memory that answers this. Say you do not know it.");
  }

  return notes;
}