/**
 * The board's four permanent columns. Urgency and importance are the caregiver's
 * own judgement — the board never scores or interprets them.
 */
// titleKey, not title: these four headings were the last untranslated text on
// the caregiver's board, and the locale keys for three of them already existed
// and were orphaned because the English lived here.
export const QUADRANTS = [
  { key: "urgent-important", titleKey: "urgentImportant", urgent: true, important: true },
  { key: "important", titleKey: "importantNotUrgent", urgent: false, important: true },
  { key: "urgent", titleKey: "urgentNotImportant", urgent: true, important: false },
  { key: "neither", titleKey: "neither", urgent: false, important: false },
];

export function quadrantFor(item) {
  const urgent = item?.is_urgent === true;
  const important = item?.is_important === true;
  return QUADRANTS.find((quadrant) => quadrant.urgent === urgent && quadrant.important === important) || QUADRANTS[3];
}