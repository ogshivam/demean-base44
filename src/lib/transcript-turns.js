/**
 * A spoken conversation, kept as turns.
 *
 * Import-free on purpose, so it can be tested by plain `node --test`: the hook
 * that feeds it cannot be, because it needs `RTCPeerConnection`.
 *
 * The voice session reports speech as a stream of small deltas, one side at a
 * time. Concatenating them into two strings - everything they said, everything
 * the companion said - loses the thing a caregiver reads a conversation for:
 * who answered what. These functions keep the order and the interleaving, and
 * when a conversation is longer than the server will take they drop the oldest
 * turns and say so, rather than silently cutting a sentence in half.
 */

/** What `saveCompanionConversation` accepts. Kept the same on purpose. */
export const TRANSCRIPT_LIMIT = 6000;

const OMITTED = "(The earlier part of this conversation is not included.)";

/**
 * Fold one delta into the turns so far. The same speaker continuing extends
 * their turn; the other speaker starting begins a new one.
 */
export function addDelta(turns, who, delta) {
  const text = typeof delta === "string" ? delta : "";
  if (!text || (who !== "you" && who !== "ada")) return turns || [];
  const list = turns || [];
  const last = list[list.length - 1];
  if (last && last.who === who) {
    return [...list.slice(0, -1), { who, text: `${last.text}${text}` }];
  }
  return [...list, { who, text }];
}

/**
 * Did the session come up with no tools?
 *
 * Observed on the live app, as the second event of every call:
 *   {"type":"error","error":{"code":"responses_validation_failed",
 *    "message":"...Error retrieving tool list from MCP server: 'app'.
 *    Http status code: 424 (Failed Dependency)"}}
 * The call then runs normally and the companion can read nothing at all - not
 * a reminder, not a memory, not a name. That is worse than a refusal, because
 * she answers anyway. Treated as fatal by the hook.
 */
export function toolsUnavailable(message) {
  if (message?.type !== "error") return false;
  const code = typeof message?.error?.code === "string" ? message.error.code : "";
  const detail = typeof message?.error?.message === "string" ? message.error.message : "";
  return code === "responses_validation_failed" || /tool list/i.test(detail);
}

/** The deltas the voice session sends, mapped to a speaker. */
export function speakerFor(eventType) {
  if (eventType === "session.input_transcript.delta") return "you";
  if (eventType === "session.output_transcript.delta") return "ada";
  return "";
}

/**
 * The transcript a person chooses to keep. Newest turns are kept when the whole
 * conversation will not fit, because what was said last is what a caregiver is
 * reading for, and the omission is stated rather than hidden.
 */
export function joinTurns(turns, { you = "Them", ada = "Ada", limit = TRANSCRIPT_LIMIT } = {}) {
  const lines = (turns || [])
    .map((turn) => ({ who: turn.who, text: String(turn.text || "").trim() }))
    .filter((entry) => entry.text)
    .map((entry) => ({ who: entry.who, line: `${entry.who === "you" ? you : ada}: ${entry.text}` }));

  const whole = lines.map((entry) => entry.line).join("\n");
  if (whole.length <= limit) return whole;

  const kept = [];
  let size = OMITTED.length + 1;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const next = size + lines[index].line.length + 1;
    if (next > limit) break;
    kept.unshift(lines[index].line);
    size = next;
  }
  return [OMITTED, ...kept].join("\n");
}

/**
 * Words a note about a conversation may never carry.
 *
 * A kept conversation can mention a medicine, a diagnosis or a fear. A one-line
 * note is read back to the person at the start of the next call and is stored
 * outside the check-in they consented to, so anything clinical is dropped
 * rather than paraphrased. The same refusal the briefing already makes.
 */
const UNSAFE_NOTE = [
  /\bdementia\b/i,
  /\balzheimer/i,
  /\bdiagnos/i,
  /\bdement/i,
  /\bmedicine\b/i,
  /\bmedication/i,
  /\btablet/i,
  /\bpill/i,
  /\bdose\b/i,
  /\bmg\b/i,
  /\bsymptom/i,
  /\bdeclin/i,
  /\brisk\b/i,
  /\bscore\b/i,
  /\bconfus/i,
  /\bsuicid/i,
  /\bdepress/i,
  /\bpain\b/i,
  /\bdoctor\b/i,
  /\bhospital\b/i,
  /\bnurse\b/i,

  // The note is written in the language the person was talking in, so an
  // English-only guard is no guard at all: a Marathi note naming a medicine
  // would pass every pattern above and then be read back aloud. The medical
  // vocabulary here is the same one `companion-facts.js` routes health
  // questions by, plus the words a note would actually reach for.
  /दवाई|दवा|औषध|गोळ्या|गोळी|मात्रा|डोस/,
  /एलर्जी|अॅलर्जी|ऍलर्जी/,
  /तबीयत|तबियत|आरोग्य|प्रकृती/,
  /डॉक्टर|डाक्टर|वैद्य|नर्स|परिचारिका/,
  /अस्पताल|हॉस्पिटल|रुग्णालय|दवाखाना/,
  /दर्द|वेदना|दुखणे|दुखत/,
  /बीमारी|आजार|आजारी|लक्षण/,
  /स्मृतिभ्रंश|विसरभोळ|डिमेंशिया|अल्झाय/,
  /निदान|तपासणी|जाँच/,
  /गोंधळ|भ्रम|घबरा|भीती|उदास|नैराश्य/,
];

export const NOTE_LIMIT = 160;

/**
 * A model's sentence about a conversation, or nothing at all.
 *
 * Nothing is the safe answer and the common one: a note is a kindness, not a
 * record, so a note that is too long, empty, or carries anything clinical is
 * simply not kept.
 */
export function safeOpeningNote(value) {
  const note = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (note.length < 8 || note.length > NOTE_LIMIT) return "";
  if (UNSAFE_NOTE.some((pattern) => pattern.test(note))) return "";
  return note;
}
