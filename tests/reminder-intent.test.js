import test from "node:test";
import assert from "node:assert/strict";
import { isReminderRequest } from "../src/lib/reminder-intent.js";
test("explicit reminder requests route in English, Hindi and Marathi without treating memory questions as requests", () => {
  for (const text of ["Remind me to drink water", "मुझे दवा लेने की याद दिलाओ", "मला औषध घेण्याची आठवण करून द्या"]) assert.equal(isReminderRequest(text), true, text);
  for (const text of ["Tell me about my garden", "मुझे बचपन की याद है", "मला बालपणाची आठवण आहे"]) assert.equal(isReminderRequest(text), false, text);
});
