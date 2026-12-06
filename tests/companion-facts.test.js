import test from "node:test";
import assert from "node:assert/strict";
import {
  filterPatientContacts,
  filterPatientHealth,
  filterPatientMemories,
  formatFacts,
  missingNotes,
  reviewedAddress,
  safePhone,
  topicsForQuestion,
} from "../src/lib/companion-facts.js";

// Synthetic rows only. Nothing here touches a care space or a real person.

const reviewed = { id: "c1", name: "Meera", relation: "Daughter", phone: "+91 98765 43210", patient_visible: true, reviewed_at: "2026-11-01T00:00:00.000Z" };
const unreviewed = { id: "c2", name: "Ravi", relation: "Son", phone: "+91 90000 00000", patient_visible: true, reviewed_at: "" };
const hidden = { id: "c3", name: "Clinic", relation: "Doctor", phone: "+91 90000 11111", patient_visible: false, reviewed_at: "2026-11-01T00:00:00.000Z" };
const archived = { ...reviewed, id: "c4", name: "Old number", archived: true };

test("only checked, patient-visible, live contacts are spoken", () => {
  const allowed = filterPatientContacts([reviewed, unreviewed, hidden, archived]);
  assert.deepEqual(allowed.map((row) => row.id), ["c1"]);
});

test("health notes follow the same rule as the health screen", () => {
  const facts = [
    { id: "h1", kind: "allergy", title: "Allergic to penicillin", patient_visible: true, reviewed_at: "2026-11-02T00:00:00.000Z" },
    { id: "h2", kind: "medicine", title: "Metformin 500 mg", patient_visible: true, reviewed_at: "" },
    { id: "h3", kind: "condition", title: "Caregiver-only note", patient_visible: false, reviewed_at: "2026-11-02T00:00:00.000Z" },
    { id: "h4", kind: "other", title: "Removed", patient_visible: true, reviewed_at: "2026-11-02T00:00:00.000Z", archived: true },
  ];
  assert.deepEqual(filterPatientHealth(facts).map((row) => row.id), ["h1"]);
});

test("caregiver-only and archived memories are never grounding material", () => {
  const rows = [
    { id: "m1", title: "The garden", visibility: "patient" },
    { id: "m2", title: "A private note", visibility: "caregiver" },
    { id: "m3", title: "Deleted", visibility: "patient", archived: true },
  ];
  assert.deepEqual(filterPatientMemories(rows).map((row) => row.id), ["m1"]);
});

test("an address without a review date is withheld", () => {
  assert.equal(reviewedAddress({ home_address: "4B Sunrise", address_reviewed_at: "" }), null);
  assert.equal(reviewedAddress({ home_address: "", address_reviewed_at: "2026-11-01T00:00:00.000Z" }), null);
  assert.deepEqual(reviewedAddress({ home_address: "4B Sunrise", address_reviewed_at: "2026-11-01T00:00:00.000Z" }), {
    address: "4B Sunrise",
    reviewed_at: "2026-11-01T00:00:00.000Z",
  });
});

test("Hindi and Marathi questions route to relevant records", () => {
  assert.ok(topicsForQuestion("मेरा पता क्या है?").includes("address"));
  assert.ok(topicsForQuestion("माझा पत्ता काय आहे?").includes("address"));
  assert.ok(topicsForQuestion("आज काय आहे?").includes("today"));
  assert.ok(topicsForQuestion("मुझे याद दिलाओ").includes("reminders"));
});

test("a question is routed to the records it is about", () => {
  assert.deepEqual(topicsForQuestion("What is my home address?"), ["address"]);
  assert.deepEqual(topicsForQuestion("Who can I call for help, and what is their number?"), ["contacts"]);
  assert.deepEqual(topicsForQuestion("What is planned for today?"), ["today"]);
  assert.deepEqual(topicsForQuestion("What reminders do I have, and which have been marked done?"), ["reminders"]);
  assert.ok(topicsForQuestion("What do my approved memories say about a person, place, or event?").includes("memories"));
  assert.deepEqual(topicsForQuestion("hmm"), ["memories"]);
});

test("records are handed over as delimited data with citable labels", () => {
  const { text, labels, sources, notes } = formatFacts(
    {
      address: { address: "4B Sunrise Apartments", reviewed_at: "2026-11-01T00:00:00.000Z" },
      contacts: [{ name: "Meera", relation: "Daughter", phone: "+91 98765 43210", reviewed_at: "2026-11-01T00:00:00.000Z" }],
      memories: [{ id: "m1", title: "The garden", story: "We planted tomatoes.", people: ["Meera"] }],
    },
    { health: "unreviewed" },
  );

  assert.match(text, /<record type="home_address">/);
  assert.match(text, /<record type="contact">/);
  assert.match(text, /<record type="memory">/);
  assert.ok(labels.includes("Home address"));
  assert.ok(labels.includes("Meera"));
  assert.ok(labels.includes("The garden"));
  assert.deepEqual(sources.find((source) => source.title === "The garden"), { id: "m1", title: "The garden", type: "memory" });
  assert.equal(notes.length, 1);
  assert.match(notes[0], /checked and shared/);
});

test("a missing fact produces an honest note instead of an invented one", () => {
  assert.match(missingNotes({ address: "none" })[0], /do not know/i);
  assert.match(missingNotes({ address: "unreviewed" })[0], /checked/i);
  assert.match(missingNotes({ address: "stale" })[0], /more than a year ago/i);
  assert.deepEqual(missingNotes({}), []);
});

test("a stored phone number cannot smuggle anything but a dialable string", () => {
  assert.equal(safePhone("javascript:alert(1)"), "(1)");
  assert.equal(safePhone("+91 (0) 98765-43210"), "+91 (0) 98765-43210");
  assert.equal(safePhone(""), "");
});