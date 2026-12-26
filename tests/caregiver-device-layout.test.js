import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUADRANTS } from "../src/lib/priority-quadrants.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// The phone list replaces a 2x2 board. The one thing it must not get wrong is
// which item is at the top: the quadrant order IS the urgency order, so the
// rank the list sorts by has to agree with it.
test("the phone priority list puts urgent and important first", () => {
  const rank = (item) =>
    QUADRANTS.findIndex(
      (quadrant) => quadrant.urgent === (item.is_urgent === true) && quadrant.important === (item.is_important === true),
    );

  const items = [
    { id: "d", is_urgent: false, is_important: false },
    { id: "b", is_urgent: false, is_important: true },
    { id: "a", is_urgent: true, is_important: true },
    { id: "c", is_urgent: true, is_important: false },
    { id: "e", is_urgent: undefined, is_important: null },
  ];

  const order = [...items].sort((x, y) => rank(x) - rank(y)).map((item) => item.id);
  assert.deepEqual(order, ["a", "b", "c", "d", "e"]);

  // A missing flag is not urgent and not important, never off the end.
  assert.equal(rank({ id: "e" }), QUADRANTS.length - 1);
  assert.ok(items.every((item) => rank(item) >= 0), "every item lands in a quadrant");
});

// A different layout must never reach a destination the grant does not allow.
// The groups are presentation; navItemsFor still decides what exists.
test("grouping the navigation changed no permission check", () => {
  const shell = read("src/components/app/AppShell.jsx");
  const checks = [...shell.matchAll(/can\(membership, "(\w+)", "(\w+)"\)/g)].map((m) => `${m[1]}.${m[2]}`);

  assert.deepEqual(checks, [
    "memories.view",
    "memories.view",
    "stories.review",
    "reminders.view",
    "routines.view",
    "priority.view",
    "checkins.view",
    "checkins.view",
    // Caregiver observations gained an entry; it is shown only with its own grant.
    "observations.view",
    "checkins.view",
    "checkins.view",
    "contacts.view",
    "contacts.view",
    "health.view",
    "invitations.view",
    "invitations.view",
    "activity.view",
    "audit.view",
  ]);

  assert.match(shell, /show: membership\?\.role === "owner"/, "archived is still owner-only");
  // Every destination still carries a group, and a group with nothing in it is
  // not rendered - so a narrow grant sees no heading for what it cannot reach.
  const items = [...shell.matchAll(/\{ to: "\/[^"]+",/g)].length;
  const groups = [...shell.matchAll(/group: "\w+"/g)].length;
  assert.equal(groups, items + 1, "each item has a group (+1 for the Activity item's own line)");
  assert.match(shell, /if \(!groupItems\.length\) return null/);
});

// The structural swaps must read useViewport, not Tailwind's lg: - lg: is
// 1024px and the tablet range starts at 600, so an iPad was getting the phone
// shape.
test("the caregiver surfaces branch on useViewport, not lg:", () => {
  for (const path of [
    "src/components/app/AppShell.jsx",
    "src/routes/_authed/caregiver/priority.jsx",
    "src/routes/_authed/caregiver/dashboard.jsx",
    "src/routes/_authed/caregiver/trends.jsx",
  ]) {
    assert.match(read(path), /from "@\/lib\/useViewport"/, path);
  }

  // `ready` gates each swap: the server renders at `mobile`, and an unready
  // viewport must land on the phone shape rather than flash the wrong one.
  for (const path of [
    "src/routes/_authed/caregiver/priority.jsx",
    "src/routes/_authed/caregiver/dashboard.jsx",
    "src/routes/_authed/caregiver/trends.jsx",
  ]) {
    assert.match(read(path), /!ready \|\| isPhone/, path);
  }
  assert.match(read("src/components/app/AppShell.jsx"), /const rail = ready && name === "tablet"/);
});

// The phone list is the only way to move an item on a phone - there is no
// drag there - so it must hand PriorityCard an onMove, or the menu never
// renders and nothing on the board can be re-prioritised.
test("the phone list can still move an item", () => {
  const route = read("src/routes/_authed/caregiver/priority.jsx");
  assert.match(route, /cardProps=\{\{ \.\.\.cardProps, onMove: moveItem \}\}/);
  assert.match(read("src/components/priority/PriorityCard.jsx"), /const canMove = data\.can_edit && !!onMove && !done/);
  // and the move still refuses without the grant
  assert.match(route, /const moveItem = [\s\S]{0,80}if \(!data\?\.can_edit\) return;/);
});

// A caregiver in two care spaces must be able to leave this one at every width.
test("every width offers the care-space switcher", () => {
  const shell = read("src/components/app/AppShell.jsx");
  assert.equal([...shell.matchAll(/<SpaceSwitcher membership=\{membership\} spaces=\{spaces\} \/>/g)].length, 3,
    "sidebar, rail and drawer each render it");
});

// Every "Move to" entry rendered blank once QUADRANTS lost its `title` field.
test("the Move to menu names the quadrants", () => {
  assert.match(read("src/components/priority/PriorityCard.jsx"), /t\(target\.titleKey\)/);
  assert.ok(
    QUADRANTS.every((quadrant) => typeof quadrant.titleKey === "string" && quadrant.titleKey),
    "every quadrant has a titleKey to translate",
  );
});
