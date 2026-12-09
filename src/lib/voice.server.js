import { AGENT_INSTRUCTIONS, VOICE_INSTRUCTIONS } from "@/lib/companion-persona";
import { answerInLanguage, understandAnyLanguage } from "@/lib/languages";
import { readSecret } from "@/lib/server/secrets.server";

// The voice session runs on the platform: audio goes straight between the
// browser and the voice model, the agent behind it answers through the profile
// below, and the person's own access rules decide what the profile can see.
// Nothing here stores audio, and no model key lives in this app.
const COMPANION_VOICE = "sage";

/**
 * Why the profile is a secret and not a constant.
 *
 * A voice session given an `mcpProfileId` makes the platform fetch the tool
 * list from this app's own MCP server before the model may speak. This app has
 * no MCP server: setting one up is a Base44 builder action, and no public API
 * creates one (`PATCH .../mcp/config` answers 409 "MCP is not set up for this
 * app"). Measured on the live app, the second event of every call was:
 *
 *   responses_validation_failed - "Error retrieving tool list from MCP server:
 *   'app'. Http status code: 424"
 *
 * which the browser correctly treats as fatal. So naming the profile did not
 * give the companion tools; it stopped the companion from talking at all.
 *
 * Without the profile the session carries no tools, and the persona already
 * tells the truth about that (it says plainly that it cannot do things and
 * points at the buttons on the screen). A person gets a real conversation
 * instead of an error.
 *
 * Set `COMPANION_MCP_PROFILE_ID` once the MCP server exists and is published,
 * and the tools come back with no code change:
 *
 *   npx base44 secrets set COMPANION_MCP_PROFILE_ID 7b3c9e41a2d84f60b1c5e9d2
 */
// `readSecret` already reads an unset secret and an unreadable store as the
// same thing, which here means: talk without tools rather than refuse to talk.
const mcpProfileId = () => readSecret("COMPANION_MCP_PROFILE_ID").trim();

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
  insufficient_credits: { status: 402, message: "Talking is not available right now. Someone in the family needs to look at the app's settings." },
  // Capacity and rate limits pass.
  voice_capacity_exceeded: { status: 429, message: "A lot of people are talking right now. Please try again in a few minutes." },
  rate_limited: { status: 429, message: "Let's take a short break before trying again." },
  // These are ours to fix, not theirs to retry.
  voice_settings_rejected: { status: 503, message: "Talking isn't working just now. Someone in the family should be told." },
  unsupported_voice_model: { status: 503, message: "Talking isn't working just now. Someone in the family should be told." },
  unsupported_agent_model: { status: 503, message: "Talking isn't working just now. Someone in the family should be told." },
  invalid_request: { status: 503, message: "Talking isn't working just now. Someone in the family should be told." },
  // A real connection problem. Retrying is reasonable.
  voice_connection_failed: { status: 503, message: "I couldn't connect just now. Please try again." },
  authentication_required: { status: 401, message: "Please open Demean again and sign in." },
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
    // and the session row records which refusal it was.
    throw Object.assign(new Error(known.message), { status: known.status, code: error.code });
  }
}

function createVoiceSession(voice, { sdp, openingContext, language, openingQuestion }) {
  const profileId = mcpProfileId();
  return voice.createSession({
    sdp,
    // Omitted entirely when there is no profile: sending an empty one would be
    // a request for a tool list that cannot be fetched.
    ...(profileId ? { mcpProfileId: profileId } : {}),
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