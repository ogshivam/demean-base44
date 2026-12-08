/**
 * The languages this app speaks, in one place.
 *
 * Three different things used to be written out by hand at each call site: the
 * English name of a language for a model prompt, the BCP-47 tag the browser's
 * speech service wants, and the list of codes a validator accepts. They had
 * already drifted - every AI prompt that asked for a language spelled the map
 * out again, and voice input was pinned to "en-IN" everywhere regardless of the
 * language the person had chosen, so a Marathi speaker dictated into an English
 * recogniser and got nonsense back.
 *
 * No imports on purpose, so the rules can be tested on their own.
 */

/** The code stored against a person and held in the browser. */
export const LANGUAGES = ["en", "hi", "mr"];

export const DEFAULT_LANGUAGE = "en";

/**
 * What to call each language when telling a model which to use. English names
 * because that is what the surrounding instruction is written in; a model asked
 * to "answer in मराठी" inside an English prompt is being asked to switch
 * mid-sentence.
 */
const NAMES = { en: "English", hi: "Hindi", mr: "Marathi" };

/**
 * The tag for the browser's own speech service. India-specific, because that is
 * where these three languages are spoken together and the regional voice models
 * are markedly better for Indian English than the US ones.
 */
const SPEECH_TAGS = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };

/** An unknown or missing code is English, never a crash and never silence. */
export const isLanguage = (code) => LANGUAGES.includes(code);

export const normaliseLanguage = (code) => (isLanguage(code) ? code : DEFAULT_LANGUAGE);

export const languageName = (code) => NAMES[normaliseLanguage(code)];

export const speechLanguageTag = (code) => SPEECH_TAGS[normaliseLanguage(code)];

/**
 * The one line every AI prompt uses to fix its output language.
 *
 * It says more than "answer in Marathi" on purpose. A name, a street or a phone
 * number must survive untranslated: a companion that helpfully renders "Ashok
 * Nagar" into another script has made an address the person cannot read back to
 * a taxi driver, and a transliterated phone number is simply wrong. The second
 * sentence is the safety-critical half of this instruction.
 */
export function answerInLanguage(code) {
  return (
    `Answer in ${languageName(code)}. ` +
    "Keep names of people and places, addresses, phone numbers, medicine names and times " +
    "exactly as they are written, in their original script. Never translate or transliterate them."
  );
}

/**
 * The same rule for a prompt whose input may not be English.
 *
 * The person speaking or typing may use any of the three, and may mix them
 * mid-sentence, which is ordinary in India. The model is told to understand all
 * three rather than to expect one.
 */
export function understandAnyLanguage() {
  return (
    "The text you are given may be in English, Hindi or Marathi, or may mix them in one sentence. " +
    "Understand it whichever it is, and do not comment on the language."
  );
}
