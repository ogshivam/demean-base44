/**
 * The five activity types, as reviewed application content — not an
 * ActivityTemplate entity, and not a content management system. Changing what
 * an activity says is a code change, reviewed like any other.
 *
 * Nothing here scores, times or grades a response. "Difficulty" only changes
 * how much is asked at once (fewer pairs, fewer steps, shorter prompts) — it
 * never changes whether a response counts as right.
 */

/** The exact free-text scope a caregiver types on the existing consent page
 * (People & access → Consent) to unlock activities for the patient. Kept as
 * one constant so the server check and any caregiver-facing copy agree. */
export const ACTIVITIES_CONSENT_SCOPE = "Cognitive engagement activities";

export const DIFFICULTIES = ["easier", "usual", "more"];

export const ACTIVITY_TYPES = [
  {
    key: "photo_discussion",
    label: "Talk about a photograph",
    description: "Look at one of your own photographs and talk about it, out loud or by typing.",
    icon: "Images",
    responseModes: ["voice", "touch"],
  },
  {
    key: "object_description",
    label: "Describe something familiar",
    description: "A picture of an everyday object. Say or write what it is and what it's for.",
    icon: "Package",
    responseModes: ["voice", "touch"],
  },
  {
    key: "story_recall",
    label: "A story with Ada",
    description: "Ada will tell you a short story and ask one gentle question about it.",
    icon: "Sparkles",
    responseModes: ["voice"],
    adaLed: true,
  },
  {
    key: "routine_sequencing",
    label: "Put the day in order",
    description: "A familiar routine, mixed up. Tap the steps back into the order you'd do them.",
    icon: "ListOrdered",
    responseModes: ["touch"],
  },
  {
    key: "matching",
    label: "Simple matching",
    description: "Tap two cards that belong together.",
    icon: "Grid2x2",
    responseModes: ["touch"],
  },
];

export function getActivityType(key) {
  return ACTIVITY_TYPES.find((item) => item.key === key) || null;
}

/** Calm, optional hints — never "the right answer", just a gentle nudge. */
export const HINTS = {
  photo_discussion: [
    "Take your time. There's no hurry.",
    "It's all right if nothing comes to mind — just enjoy looking at it.",
  ],
  object_description: ["Look closely at its shape and what it's made of.", "Think of a time you held one like it."],
  story_recall: ["There's no wrong answer — just say what the story brings to mind."],
  routine_sequencing: ["Think about what usually happens first in your day."],
  matching: ["Tap one card, then tap the one you think goes with it."],
};

export const PHOTO_DISCUSSION_PROMPTS = [
  "Who is in this photograph?",
  "What do you remember about this day?",
  "Where do you think this was taken?",
];

/** Difficulty only trims how many prompts are offered at once. */
export function promptsFor(difficulty) {
  const count = difficulty === "easier" ? 1 : difficulty === "more" ? 3 : 2;
  return PHOTO_DISCUSSION_PROMPTS.slice(0, count);
}

export const OBJECT_DESCRIPTION_PROMPTS = ["What is this called?", "What is it used for?", "Have you used one like this?"];

/** Everyday objects, described rather than scored. No photo pipeline needed. */
export const STATIC_OBJECTS = [
  { id: "cup", name: "A cup", icon: "Coffee" },
  { id: "chair", name: "A chair", icon: "Armchair" },
  { id: "keys", name: "A set of keys", icon: "Key" },
  { id: "umbrella", name: "An umbrella", icon: "Umbrella" },
  { id: "clock", name: "A clock", icon: "Clock" },
  { id: "spoon", name: "A spoon", icon: "Utensils" },
  { id: "book", name: "A book", icon: "BookOpen" },
  { id: "comb", name: "A comb", icon: "Scissors" },
];

export function objectSetFor(difficulty) {
  const count = difficulty === "easier" ? 3 : difficulty === "more" ? 8 : 5;
  return STATIC_OBJECTS.slice(0, count);
}

/**
 * Everyday pairs for the matching game — plain, familiar things that belong
 * together. Offline, deterministic, no image pipeline needed.
 */
const MATCHING_PAIRS = [
  ["Cup", "Saucer"],
  ["Key", "Lock"],
  ["Sock", "Shoe"],
  ["Comb", "Hair"],
  ["Kettle", "Teapot"],
  ["Spoon", "Bowl"],
  ["Hat", "Head"],
  ["Needle", "Thread"],
];

export function matchingSetFor(difficulty) {
  const count = difficulty === "easier" ? 4 : difficulty === "more" ? 8 : 6;
  return MATCHING_PAIRS.slice(0, count);
}

/**
 * A clean entry point for the spoken companion (Ada) to lead the story-recall
 * activity, so that thread never needs to import this app's server code.
 * Pure content: no entities, no database, no scoring.
 */
export function getStoryRecallPrompt({ difficulty = "usual", preferredName = "" } = {}) {
  const who = preferredName ? ` for ${preferredName}` : "";
  const length = difficulty === "easier" ? "very short (two or three sentences)" : difficulty === "more" ? "a few sentences longer than usual" : "short";
  return [
    `Tell a warm, ${length} story${who}, drawn from what you already know about their life.`,
    "Then ask one simple, gentle question about it.",
    "Never test, score or correct their answer. If they don't remember, reassure them kindly and move on.",
  ].join(" ");
}
