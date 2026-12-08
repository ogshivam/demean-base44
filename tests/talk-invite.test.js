import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INVITE_WINDOW_MINUTES, inviteDue, inviteInQuietHours } from "../src/lib/invite-due.js";
import { pickMemories } from "../src/lib/companion-facts.js";
import { NOTIFICATION_TYPES, NOTIFICATION_TYPE_KEYS } from "../src/lib/notification-types.js";

const now = { date: "2026-12-08", weekday: 2, minutes: 10 * 60 };
const on = {
  voice_enabled: true,
  invite_enabled: true,
  patient_opt_out: false,
  invite_time: "10:00",
  days_of_week: [0, 1, 2, 3, 4, 5, 6],
  invite_sent_on: "",
};

test("an invitation needs all three consents, not any of them", () => {
  assert.equal(inviteDue(on, now), true);
  assert.equal(inviteDue({ ...on, voice_enabled: false }, now), false, "the family never agreed to talking at all");
  assert.equal(inviteDue({ ...on, invite_enabled: false }, now), false, "the family did not ask for invitations");
  assert.equal(inviteDue({ ...on, patient_opt_out: true }, now), false, "they asked not to be prompted, and that wins");
});

test("nobody is invited twice in one day", () => {
  assert.equal(inviteDue({ ...on, invite_sent_on: "2026-12-08" }, now), false);
  assert.equal(inviteDue({ ...on, invite_sent_on: "2026-12-07" }, now), true, "yesterday's invitation does not block today's");
});

test("the window is wide enough for a missed tick and never wraps into the night", () => {
  for (const offset of [0, 5, INVITE_WINDOW_MINUTES - 1]) {
    assert.equal(inviteDue(on, { ...now, minutes: 10 * 60 + offset }), true, `${offset} minutes late is still the morning`);
  }
  assert.equal(inviteDue(on, { ...now, minutes: 10 * 60 + INVITE_WINDOW_MINUTES }), false, "a quarter of an hour late is too late");
  assert.equal(inviteDue(on, { ...now, minutes: 10 * 60 - 1 }), false, "never early");
  assert.equal(inviteDue(on, { ...now, minutes: 23 * 60 + 50 }), false, "never at ten to midnight");
});

test("a day the family did not choose is not a day to interrupt", () => {
  assert.equal(inviteDue({ ...on, days_of_week: [0, 6] }, now), false, "Tuesday is not the weekend");
  assert.equal(inviteDue({ ...on, days_of_week: [] }, now), true, "no chosen days means every day");
  assert.equal(inviteDue({ ...on, days_of_week: undefined }, now), true);
});

test("a time nobody can read is not a time to send at", () => {
  // Malformed is refused; unset is simply the default. "9:00" is refused on
  // purpose: every clock in this app is zero-padded HH:MM, and guessing which
  // 9 someone meant is how a person gets woken up.
  for (const bad of ["9:00", "25:00", "10:60", "soon", "10", "1000"]) {
    assert.equal(inviteDue({ ...on, invite_time: bad }, now), false, `${JSON.stringify(bad)} must not invite anyone`);
  }
  for (const unset of [undefined, null, ""]) {
    assert.equal(inviteDue({ ...on, invite_time: unset }, now), true, "no time at all falls back to 10:00");
  }
});

test("a missing schedule or clock invites nobody", () => {
  assert.equal(inviteDue(null, now), false);
  assert.equal(inviteDue(on, null), false);
  assert.equal(inviteDue(undefined, undefined), false);
});

test("the invitation can be switched off like any other kind of notification", () => {
  assert.ok(NOTIFICATION_TYPE_KEYS.includes("companion_invite"));
  // The hand-written validator enum fell behind this list once already.
  const fns = readFileSync(new URL("../src/lib/fns/notifications.js", import.meta.url), "utf8");
  assert.match(fns, /z\.enum\(NOTIFICATION_TYPE_KEYS\)/, "the validator must be derived from the list, not retyped");
  assert.match(fns, /\.max\(NOTIFICATION_TYPE_KEYS\.length\)/, "and so must its cap");
  assert.equal(NOTIFICATION_TYPE_KEYS.length, NOTIFICATION_TYPES.length);
});

test("the invitation copy says nothing about the person", () => {
  const source = readFileSync(new URL("../src/lib/server/talk-invite.server.js", import.meta.url), "utf8");
  // A notification lands on a lock screen anyone can read.
  assert.match(source, /kind: "companion_invite"/);
  assert.doesNotMatch(source, /bypassQuietHours/, "an invitation to chat is not a medicine reminder");
  assert.match(source, /relatedId: ""/, "nothing about a record travels in the notification");
});

// --- how far back the companion can remember ---

const memory = (id, title, body = "") => ({ id, title, body, people: [], tags: [] });

test("a memory far down the library is still found", () => {
  // The scan used to be the 24 newest, so this one did not exist as far as the
  // companion was concerned, and "Who is Meera?" answered "I don't know".
  const rows = [
    ...Array.from({ length: 60 }, (_, index) => memory(`m${index}`, `Something ordinary ${index}`)),
    memory("old", "The day Meera was born"),
  ];
  const picked = pickMemories(rows, "Who is Meera?");
  assert.equal(picked.length, 1);
  assert.equal(picked[0].id, "old");
});

test("a question that names something unrelated gets nothing, not the newest three", () => {
  // Handing over unrelated memories invites a warm, confident answer about the
  // wrong thing, which is worse than "I don't know that one".
  const rows = [memory("a", "A walk in Pune"), memory("b", "Diwali at home")];
  assert.deepEqual(pickMemories(rows, "Who is Shilpa?"), []);
});

test("an open invitation still offers the newest memories", () => {
  const rows = [memory("a", "A walk in Pune"), memory("b", "Diwali at home"), memory("c", "The wedding")];
  for (const asked of ["Tell me a story", "Tell me about my life", "tell me something happy", ""]) {
    assert.ok(pickMemories(rows, asked).length > 0, `"${asked}" is an invitation, not a search`);
  }
});

test("an open invitation in Hindi or Marathi is an invitation too", () => {
  // These used to come back empty: the Devanagari tokens were in neither word
  // list, so an invitation read as a search for a person by that name and the
  // companion said "I don't know that one". An English speaker asking the same
  // thing was told a story.
  const rows = [memory("a", "पुण्यातील बाग"), memory("b", "दिवाळी"), memory("c", "लग्न")];
  for (const asked of [
    "मला एक गोष्ट सांग",
    "मुझे कोई कहानी सुनाओ",
    "माझ्या आयुष्याबद्दल सांग",
    "मुझे अपनी यादें बताओ",
  ]) {
    assert.ok(pickMemories(rows, asked).length > 0, `"${asked}" is an invitation, not a search`);
  }
  assert.deepEqual(pickMemories(rows, "शिल्पा कोण आहे?"), [], "a name nobody wrote down is still unknown");
});

test("a short word is not matched inside a longer one", () => {
  // "me" scored "home" by substring, so "Tell me a story" picked an unrelated
  // memory and the companion answered confidently about the wrong thing.
  const rows = [memory("a", "Diwali at home"), memory("b", "A walk in Pune")];
  assert.deepEqual(pickMemories(rows, "Who is Ame?"), [], "a three-letter name is not a match inside 'home'");
  // A long token may still match inside a word, so a plural still finds it.
  assert.equal(pickMemories([memory("w", "The weddings")], "Tell me about the wedding")[0]?.id, "w");
});

test("a tag is a word the family filed a memory under, so it can be searched", () => {
  const rows = [{ id: "a", title: "A quiet afternoon", body: "", people: [], tags: ["garden"] }];
  assert.equal(pickMemories(rows, "Tell me about the garden")[0]?.id, "a");
});

test("an invitation inside quiet hours is a time nothing arrives at", () => {
  // Measured on the live app: quiet hours 21:00-07:00, invitation accepted at
  // 00:20, and `invite_sent_on` stayed null every day.
  assert.equal(inviteInQuietHours("00:20", "21:00", "07:00"), true, "a wrapped window covers after midnight");
  assert.equal(inviteInQuietHours("22:30", "21:00", "07:00"), true, "and before midnight");
  assert.equal(inviteInQuietHours("10:00", "21:00", "07:00"), false, "the middle of the day is fine");
  // The fifteen-minute window counts: half of this one is silenced.
  assert.equal(inviteInQuietHours("20:55", "21:00", "07:00"), true, "a window that runs into quiet hours warns");
  assert.equal(inviteInQuietHours("06:50", "21:00", "07:00"), true, "so does one that starts inside them");
  assert.equal(inviteInQuietHours("07:00", "21:00", "07:00"), false, "quiet hours end at the end time");
  // Quiet hours that do not wrap.
  assert.equal(inviteInQuietHours("13:30", "13:00", "14:00"), true, "a same-day window is honoured");
  assert.equal(inviteInQuietHours("09:00", "13:00", "14:00"), false);
  // No quiet hours at all.
  assert.equal(inviteInQuietHours("09:00", "08:00", "08:00"), false, "start equal to end means no quiet hours");
  // Garbage never warns, because the server falls back to its own defaults.
  assert.equal(inviteInQuietHours("9:00", "21:00", "07:00"), false, "a malformed time is refused elsewhere");
  assert.equal(inviteInQuietHours("", "", ""), false, "unset falls back to 10:00 against 21:00-07:00");
});
