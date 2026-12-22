import { AGENT_INSTRUCTIONS, VOICE_INSTRUCTIONS } from "@/lib/companion-persona";
import { answerInLanguage, understandAnyLanguage } from "@/lib/languages";

// The voice session runs on the platform: audio goes straight between the
// browser and the voice model, the agent behind it answers through the profile
// below, and the person's own access rules decide what the profile can see.
// Nothing here stores audio, and no model key lives in this app.
const COMPANION_VOICE = "sage";

/**
 * The profile id is required, not optional. Measured, twice.
 *
 * This app has no MCP server, so the platform cannot fetch the tool list the
 * profile points at, and every call's second event is:
 *
 *   responses_validation_failed - "Error retrieving tool list from MCP server:
 *   'app'. Http status code: 424"
 *
 * That error is NOT fatal. The session stays up, the model speaks, captions
 * arrive and the session ends `completed` - it simply has no tools. Verified
 * against the live app on 2026-12-08: fluent spoken Marathi, turns captured.
 *
 * Omitting the id to avoid the error does not work: the SDK sends
 * `mcp_profile_id` unconditionally, so an undefined one reaches the backend as
 * a missing required field and the session is refused in about 300ms. Measured
 * on the live app on 2026-12-09, recorded as a failed AgentSession.
 *
 * So the id always goes. It is this app's own profile identifier, not a
 * credential: the profile carries the tool list, not a key, and every call it
 * makes is still bounded by the signed-in person's own access rules.
 */
const MCP_PROFILE_ID = "7b3c9e41a2d84f60b1c5e9d2";

const unavailable = () =>
  Object.assign(new Error("The voice companion is not available right now."), {
    status: 503,
    code: "VOICE_UNAVAILABLE",
  });

/**
 * What the platform's refusal actually means.
 *
 * The SDK throws a `Base44Error` with a `code`; the app used to flatten every
 * one of them into "I couldn't connect just now. Please try again." Three of
 * these never succeed on a retry, so telling a person to try again is telling
 * them to press the button until they give up. The status is what the browser
 * maps to the sentence it says out loud.
 */
const VOICE_FAILURES = {
  // Out of AI credits. Retrying cannot help; the family has to act.
  insufficient_credits: { status: 402, messageKey: "voiceErrCredits", message: "Talking is not available right now. Someone in the family needs to look at the app's settings." },
  // Capacity and rate limits pass.
  voice_capacity_exceeded: { status: 429, messageKey: "voiceErrBusy", message: "A lot of people are talking right now. Please try again in a few minutes." },
  rate_limited: { status: 429, messageKey: "voiceErrSlowDown", message: "Let's take a short break before trying again." },
  // These are ours to fix, not theirs to retry.
  voice_settings_rejected: { status: 503, messageKey: "voiceErrTellFamily", message: "Talking isn't working just now. Someone in the family should be told." },
  unsupported_voice_model: { status: 503, messageKey: "voiceErrTellFamily", message: "Talking isn't working just now. Someone in the family should be told." },
  unsupported_agent_model: { status: 503, messageKey: "voiceErrTellFamily", message: "Talking isn't working just now. Someone in the family should be told." },
  invalid_request: { status: 503, messageKey: "voiceErrTellFamily", message: "Talking isn't working just now. Someone in the family should be told." },
  // A real connection problem. Retrying is reasonable.
  voice_connection_failed: { status: 503, messageKey: "voiceErrConnect", message: "I couldn't connect just now. Please try again." },
  authentication_required: { status: 401, messageKey: "voiceErrSignIn", message: "Please open Demean again and sign in." },
};

export async function startVoiceSession(base44, { sdp, openingContext, language = "en", openingQuestion = "" }) {
  const voice = base44.asServiceRole?.voice;
  if (typeof voice?.createSession !== "function") throw unavailable();

  try {
    return await createVoiceSession(voice, { sdp, openingContext, language, openingQuestion });
  } catch (error) {
    const known = VOICE_FAILURES[error?.code];
    if (!known) throw error;
    // The platform's own code is kept, so a caller can still tell these apart
    // and the session row records which refusal it was. `messageKey` is what
    // the person actually reads: the English `message` is the fallback and the
    // text that lands in the session row, but a Hindi or Marathi speaker must
    // not be told in English that the family is out of credits.
    throw Object.assign(new Error(known.message), {
      status: known.status,
      code: error.code,
      messageKey: known.messageKey,
    });
  }
}

function createVoiceSession(voice, { sdp, openingContext, language, openingQuestion }) {
  return voice.createSession({
    sdp,
    mcpProfileId: MCP_PROFILE_ID,
    voice: COMPANION_VOICE,
    voiceInstructions: [...VOICE_INSTRUCTIONS, answerInLanguage(language), understandAnyLanguage()].join("\n"),
    agentInstructions: AGENT_INSTRUCTIONS.join("\n"),
    // The developer message is facts only, written for the agent — never
    // instructions built from browser text.
    //
    // The question, when there is one, is the person's own words: they asked it
    // in writing a moment ago and chose to carry on out loud, so it is placed
    // as what *they* said, not as a developer instruction. Nothing the browser
    // sends is ever placed as `assistant`: an answer in that role is an
    // instruction the model trusts, and the browser is not trusted.
    initialMessages: [
      openingContext ? { role: "developer", text: openingContext } : null,
      openingQuestion ? { role: "user", text: openingQuestion } : null,
    ].filter(Boolean),
  });
}

export async function endVoiceSession(base44, sessionId) {
  const voice = base44.asServiceRole?.voice;
  if (!sessionId || typeof voice?.endSession !== "function") return;
  // Ending twice is safe; a failed hang-up must never leave the person stuck.
  await voice.endSession(sessionId).catch(() => {});
}