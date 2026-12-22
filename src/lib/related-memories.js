/**
 * Scoring for "related memories" (M3), pulled out of the server function so
 * it can be unit-tested without a database. Only *confirmed* person links
 * count toward a match — an unconfirmed guess at who someone is must never
 * widen what gets surfaced as related to another memory.
 */
import { confirmedLinks } from "./person-links.js";

const WEIGHT = { person: 6, place: 3, date: 3, tag: 1 };

/** Score one candidate memory against the subject memory. 0 means unrelated. */
export function scoreRelatedMemory(subject, candidate) {
  let score = 0;

  const subjectConfirmed = new Set(confirmedLinks(subject.person_links).map((link) => link.member_id));
  const candidateConfirmed = confirmedLinks(candidate.person_links).map((link) => link.member_id);
  if (candidateConfirmed.some((id) => subjectConfirmed.has(id))) score += WEIGHT.person;

  if (subject.place && candidate.place && subject.place.toLowerCase() === candidate.place.toLowerCase()) {
    score += WEIGHT.place;
  }

  if (subject.memory_date && candidate.memory_date && subject.memory_date === candidate.memory_date) {
    score += WEIGHT.date;
  }

  const subjectTags = new Set(subject.tags || []);
  const sharedTags = (candidate.tags || []).filter((tag) => subjectTags.has(tag));
  score += sharedTags.length * WEIGHT.tag;

  return score;
}

/** Ranks candidates by relevance to `subject`, dropping anything unrelated. */
export function rankRelatedMemories(subject, candidates, limit = 8) {
  return candidates
    .map((candidate) => ({ candidate, score: scoreRelatedMemory(subject, candidate) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => ({ ...item.candidate, score: item.score }));
}
