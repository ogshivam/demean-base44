/**
 * The board's four permanent columns. Urgency and importance are the caregiver's
 * own judgement — the board never scores or interprets them.
 */
export const QUADRANTS = [
  { key: "urgent-important", title: "Urgent & important", urgent: true, important: true },
  { key: "important", title: "Important, not urgent", urgent: false, important: true },
  { key: "urgent", title: "Urgent, not important", urgent: true, important: false },
  { key: "neither", title: "Neither urgent nor important", urgent: false, important: false },
];

export function quadrantFor(item) {
  const urgent = item?.is_urgent === true;
  const important = item?.is_important === true;
  return QUADRANTS.find((quadrant) => quadrant.urgent === urgent && quadrant.important === important) || QUADRANTS[3];
}