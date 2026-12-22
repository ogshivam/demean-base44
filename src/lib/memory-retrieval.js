/**
 * Standalone memory retrieval for the companion's grounding.
 *
 * `companion-facts.server.js` used to read only the 200 most recent memories
 * and rank them by raw word overlap. A memory past that window, or one found
 * only by an alternative spelling of a name, did not exist as far as the
 * companion was concerned — "Who is Meera?" answered "I don't know that one"
 * while Meera's memory sat further back in the book.
 *
 * This module is deliberately free of `@/` aliases and of any import from
 * `companion-facts.js` so it can be unit-tested with plain `node --test` and
 * so it does not shift under another agent's concurrent edits to that file.
 * It returns raw memory rows, unshaped, the same contract `pickMemories`
 * already has — the caller keeps doing its own shaping and its own visibility
 * filtering (caregiver-only, archived). This module does not re-apply those
 * rules; the caller is the one place that already gets them right.
 */

import { entityPages } from "./entity-pages.js";

// ponytail: hard scan cap, not a real pagination UI. Raise this (or add a
// second pass keyed by an index) if a care space's memory book outgrows it.
export const SCAN_CAP = 2000;
const PAGE_SIZE = 200;

/** Minimum score for a memory to be considered a match at all. */
const MIN_SCORE = 1;

const WORD_MATCH_FROM = 5;

/** Strip accents/diacritics, lowercase, collapse punctuation to spaces. */
function fold(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordsOf(text) {
  return new Set(fold(text).split(" ").filter(Boolean));
}

/**
 * Does `token` appear in `haystack`? Mirrors the rule `companion-facts.js`
 * learned the hard way: a short token ("me") must match a whole word, or it
 * matches inside "home" and scores an unrelated memory as relevant. A longer
 * token may still match inside another word, so "wedding" finds "weddings".
 */
function tokenMatches(haystackWords, haystackText, token) {
  if (token.length >= WORD_MATCH_FROM) return haystackText.includes(token);
  return haystackWords.has(token);
}

/**
 * A cheap phonetic-ish fold for names, not a real Soundex: doubles collapse,
 * a handful of interchangeable sounds normalise, so "Catherine"/"Katherine"
 * and "Stephen"/"Steven" land on the same key. Good enough to catch the
 * alternative spellings families actually type; nothing more ambitious.
 */
function nameKey(value) {
  return fold(value)
    .replace(/(.)\1+/g, "$1") // doubled letters
    .replace(/ph/g, "f")
    .replace(/[kc]/g, "k")
    .replace(/y/g, "i")
    .replace(/ee|ea/g, "i")
    .replace(/v/g, "w")
    .replace(/[aeiou]+/g, "a");
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "was", "were", "his", "her", "hers", "our", "ours",
  "their", "them", "they", "she", "him", "you", "your", "from", "into", "about", "when", "then",
  "than", "there", "here", "have", "had", "has", "not", "but", "all", "one", "two", "day", "did",
  "does", "doing", "been", "being", "would", "could", "should", "very", "just", "also", "still",
  "me", "my", "mine", "who", "what", "where", "which", "tell", "know", "did",
]);

function queryTokens(question) {
  return [...wordsOf(question)].filter((word) => word.length >= 2 && !STOPWORDS.has(word));
}

function queryNameKeys(question) {
  return new Set(queryTokens(question).filter((word) => word.length >= 3).map(nameKey));
}

/**
 * Scores one memory row against a question's tokens. Weighted so a name or
 * title hit outranks a hit buried in the story text — otherwise this is just
 * word overlap with pagination, which is the defect being fixed.
 */
function scoreMemory(row, tokens, nameKeys) {
  const titleWords = wordsOf(row.title);
  const titleText = ` ${fold(row.title)} `;
  const peopleWords = wordsOf((row.people || []).join(" "));
  const peopleText = ` ${fold((row.people || []).join(" "))} `;
  const peopleKeys = new Set((row.people || []).flatMap((name) => fold(name).split(" ")).map(nameKey));
  const tagWords = wordsOf((row.tags || []).join(" "));
  const tagText = ` ${fold((row.tags || []).join(" "))} `;
  const placeWords = wordsOf(row.place);
  const placeText = ` ${fold(row.place)} `;
  const dateWords = wordsOf(`${row.memory_date || ""} ${row.era || ""}`);
  const dateText = ` ${fold(`${row.memory_date || ""} ${row.era || ""}`)} `;
  const bodyWords = wordsOf(row.body);
  const bodyText = ` ${fold(row.body)} `;

  let score = 0;
  for (const token of tokens) {
    if (tokenMatches(peopleWords, peopleText, token)) score += 5;
    if (tokenMatches(titleWords, titleText, token)) score += 4;
    if (tokenMatches(placeWords, placeText, token)) score += 3;
    if (tokenMatches(tagWords, tagText, token)) score += 3;
    if (tokenMatches(dateWords, dateText, token)) score += 2;
    if (tokenMatches(bodyWords, bodyText, token)) score += 1;
  }
  // Alternative spellings: a name-shaped query token that folds to the same
  // key as one of this memory's people, even with no exact word match at all.
  for (const key of nameKeys) {
    if (peopleKeys.has(key)) score += 4;
  }
  return score;
}

/**
 * Bounded, paged candidate retrieval over a care space's memories, ranked
 * against a question by normalised names, alternative spellings, titles,
 * tags, place, date and story text.
 *
 * `db.Memory` is any object with a `.filter(query, options)` the way the
 * platform's entity client works; `entityPages` drives it. The caller passes
 * whatever visibility-scoping `query` it already applies (care space,
 * archived, caregiver-only) — this module adds none of its own, so it cannot
 * drift from the one place that already gets that right.
 *
 * Returns raw memory rows, newest-scoring first, capped at `limit`. Stops
 * scanning once `scanCap` rows have been read, even mid-page — bounded, not
 * "the whole book every time".
 */
export async function retrieveMemories(memoryEntity, query, question, { limit = 4, scanCap = SCAN_CAP } = {}) {
  const tokens = queryTokens(question);
  const nameKeys = queryNameKeys(question);
  const scanned = [];
  let count = 0;
  // Newest first, so a cap that truncates the scan still favours the most
  // recently written memories over an arbitrary platform default order —
  // and so the "no question" fallback below is backed by a real DB sort
  // rather than only the JS sort over whatever page happened to be scanned.
  for await (const row of entityPages(memoryEntity, query, PAGE_SIZE, { sort: "-created_date" })) {
    scanned.push(row);
    count += 1;
    if (count >= scanCap) break;
  }

  if (!tokens.length && !nameKeys.size) {
    // No question at all: newest first is the only sane fallback, same as
    // the caller's existing behaviour for an open invitation.
    return scanned
      .slice()
      .sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")))
      .slice(0, limit);
  }

  const scored = scanned
    .map((row) => ({ row, score: scoreMemory(row, tokens, nameKeys) }))
    .filter((item) => item.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((item) => item.row);
}
