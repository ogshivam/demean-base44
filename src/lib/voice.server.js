import { AGENT_INSTRUCTIONS, VOICE_INSTRUCTIONS } from "@/lib/companion-persona";
import { answerInLanguage, understandAnyLanguage } from "@/lib/languages";

// The voice session runs on the platform: audio goes straight between the
// browser and the voice model, the agent behind it answers through the profile
// below, and the person's own access rules decide what the profile can see.
// Nothing here stores audio, and no model key lives in this app.
const COMPANION_PROFILE_ID = "7b3c9e41a2d84f60b1c5e9d2";
const COMPANION_VOICE = "sage";

const unavailable = () =>
  Object.assign(new Error("The voice companion is not available right now."), {
    status: 503,
    code: "VOICE_UNAVAILABLE",
  });

export async function startVoiceSession(base44, { sdp, openingContext, language = "en" }) {
  const voice = base44.asServiceRole?.voice;
  if (typeof voice?.createSession !== "function") throw unavailable();

  return voice.createSession({
    sdp,
    mcpProfileId: COMPANION_PROFILE_ID,
    voice: COMPANION_VOICE,
    voiceInstructions: [...VOICE_INSTRUCTIONS, answerInLanguage(language), understandAnyLanguage()].join("\n"),
    agentInstructions: AGENT_INSTRUCTIONS.join("\n"),
    // Facts only, written for the agent — never instructions built from browser text.
    initialMessages: openingContext ? [{ role: "developer", text: openingContext }] : undefined,
  });
}

export async function endVoiceSession(base44, sessionId) {
  const voice = base44.asServiceRole?.voice;
  if (!sessionId || typeof voice?.endSession !== "function") return;
  // Ending twice is safe; a failed hang-up must never leave the person stuck.
  await voice.endSession(sessionId).catch(() => {});
}