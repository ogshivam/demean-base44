/** Only explicit reminder requests are routed to the reminder handoff. */
export function isReminderRequest(value) {
  const text = String(value || "").trim();
  return /^(?:please\s+)?(?:remind me to|set (?:a )?reminder to|create (?:a )?reminder to)\b/i.test(text) ||
    /^(?:कृपया\s*)?(?:मुझे|मुझको)\s+(?:.+?\s+)?याद\s+दिल(?:ाओ|ाएं|ाएँ|ाना|ाइए)/u.test(text) ||
    /^(?:कृपया\s*)?मला\s+(?:.+?\s+)?आठवण\s+करून\s+(?:दे|द्या|देत)/u.test(text);
}
