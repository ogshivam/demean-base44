/**
 * The plain, framework-free part of voice input: what the browser's speech
 * service reports, and the wording a patient sees when it fails. Kept apart
 * from React so it can be exercised directly.
 *
 * Nothing here records, uploads or stores audio. The browser turns speech into
 * text and hands back text only.
 */

/**
 * The default tag, kept for callers that have no language to hand. A caller
 * that knows the person's language should pass `speechLanguageTag(language)`
 * instead - dictating Marathi into an English recogniser returns nonsense, and
 * the patient has no way to tell that is what happened.
 */
export const SPEECH_LANGUAGE = "en-IN";

const TYPE_INSTEAD = "You can type your question below instead.";

/** Every failure says what happened and that typing still works. */
export const SPEECH_ERRORS = {
  unsupported: {
    title: "Speaking isn't available in this browser",
    body: TYPE_INSTEAD,
  },
  "not-allowed": {
    title: "The microphone is blocked",
    body: `Demean isn't allowed to use the microphone. Allow it in your browser settings, or ${TYPE_INSTEAD.toLowerCase()}`,
  },
  "service-not-allowed": {
    title: "The microphone is blocked",
    body: `Demean isn't allowed to use the microphone. Allow it in your browser settings, or ${TYPE_INSTEAD.toLowerCase()}`,
  },
  "audio-capture": {
    title: "No microphone was found",
    body: TYPE_INSTEAD,
  },
  "no-speech": {
    title: "I didn't hear anything",
    body: "Tap the microphone and speak a little closer, or type your question below.",
  },
  network: {
    title: "Listening couldn't reach the speech service",
    body: "Check the connection, or type your question below.",
  },
  "language-not-supported": {
    title: "This browser can't listen in English (India)",
    body: TYPE_INSTEAD,
  },
  unknown: {
    title: "Listening stopped",
    body: `Tap the microphone to try again, or ${TYPE_INSTEAD.toLowerCase()}`,
  },
};

export function speechError(code) {
  return SPEECH_ERRORS[code] || SPEECH_ERRORS.unknown;
}

/**
 * Reads one recognition event into what is settled and what is still changing.
 * Only results from the reported index onwards are new, so earlier finals are
 * never counted twice.
 */
export function readResults(event) {
  let finalText = "";
  let interimText = "";
  const results = event?.results;
  if (!results) return { finalText, interimText };

  const start = typeof event.resultIndex === "number" ? event.resultIndex : 0;
  for (let index = start; index < results.length; index += 1) {
    const result = results[index];
    const text = result?.[0]?.transcript || "";
    if (result?.isFinal) finalText += text;
    else interimText += text;
  }
  return { finalText, interimText };
}

/** Adds a newly settled phrase to what was already heard. */
export function mergeTranscript(previous, chunk) {
  return `${previous || ""} ${chunk || ""}`.replace(/\s+/g, " ").trim();
}