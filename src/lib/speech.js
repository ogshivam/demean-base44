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

/**
 * Every failure says what happened and that typing still works - in the
 * person's own language. Each entry is a pair of locale key *names*, not
 * English text: a patient who speaks Hindi or Marathi must not be told their
 * microphone is blocked in English. The caller renders them with
 * `t(error.titleKey)` / `t(error.bodyKey)` (see `useLanguage()`), the same
 * indirect-key pattern `translate.js` already uses for `today.js`'s
 * `greeting_key` - `locale-coverage.test.js` only catches a *literal*
 * `t("...")` call, so a dynamic key is the only way to keep this file free of
 * React while still landing in the translator.
 *
 * English strings are kept alongside each key, for a caller with no `t()` at
 * hand (there are none left in this app, but a framework-free fallback is the
 * point of this module) and for `docs/pending-keys-ada.json`.
 */
export const SPEECH_ERRORS = {
  unsupported: {
    titleKey: "speechErrUnsupportedTitle",
    bodyKey: "speechErrUnsupportedBody",
    title: "Speaking isn't available in this browser",
    body: "You can type your question below instead.",
  },
  "not-allowed": {
    titleKey: "speechErrNotAllowedTitle",
    bodyKey: "speechErrNotAllowedBody",
    title: "The microphone is blocked",
    body: "Demean isn't allowed to use the microphone. Allow it in your browser settings, or you can type your question below instead.",
  },
  "service-not-allowed": {
    titleKey: "speechErrNotAllowedTitle",
    bodyKey: "speechErrNotAllowedBody",
    title: "The microphone is blocked",
    body: "Demean isn't allowed to use the microphone. Allow it in your browser settings, or you can type your question below instead.",
  },
  "audio-capture": {
    titleKey: "speechErrAudioCaptureTitle",
    bodyKey: "speechErrAudioCaptureBody",
    title: "No microphone was found",
    body: "You can type your question below instead.",
  },
  "no-speech": {
    titleKey: "speechErrNoSpeechTitle",
    bodyKey: "speechErrNoSpeechBody",
    title: "I didn't hear anything",
    body: "Tap the microphone and speak a little closer, or type your question below.",
  },
  network: {
    titleKey: "speechErrNetworkTitle",
    bodyKey: "speechErrNetworkBody",
    title: "Listening couldn't reach the speech service",
    body: "Check the connection, or type your question below.",
  },
  "language-not-supported": {
    titleKey: "speechErrLanguageNotSupportedTitle",
    bodyKey: "speechErrLanguageNotSupportedBody",
    title: "This browser can't listen in this language",
    body: "You can type your question below instead.",
  },
  unknown: {
    titleKey: "speechErrUnknownTitle",
    bodyKey: "speechErrUnknownBody",
    title: "Listening stopped",
    body: "Tap the microphone to try again, or you can type your question below instead.",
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