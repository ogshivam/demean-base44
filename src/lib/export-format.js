/**
 * Turning records into readable documents. Everything here is pure: given the
 * same records it produces the same text, which is what makes an export
 * checkable rather than a pile of JSON.
 */

const pad = (value) => String(value).padStart(2, "0");

export function slugify(value, fallback = "untitled") {
  const clean = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return clean || fallback;
}

/**
 * A stored value is only treated as a moment if it actually looks like one.
 * JavaScript will happily read "sometime in 1962" as 1 January 1962, and an
 * export must never invent a date that was never recorded.
 */
const looksLikeDate = (value) => {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "number") return Number.isFinite(value);
  return /^\d{4}-\d{2}-\d{2}([T ][\d:.]+.*)?$/.test(String(value).trim());
};

export function readableDate(value) {
  if (!value) return "";
  if (!looksLikeDate(value)) return String(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function readableTimestamp(value) {
  if (!value) return "";
  if (!looksLikeDate(value)) return String(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${readableDate(value)} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

export function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers, rows) {
  return [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\n");
}

const bullet = (label, value) => (value ? `- **${label}:** ${value}\n` : "");

export function buildReadme(ctx) {
  const {
    spaceName,
    patientName,
    timezone,
    requestedBy,
    generatedAt,
    counts,
    warnings = [],
  } = ctx;

  const folderLines = [
    ["README.md", "This file."],
    ["care-space.json", "The care space itself: its name, timezone, the person it is about, and every member with their role."],
    ["memories/", "One folder per memory, numbered in the order they were added."],
    ["memories/…/memory.md", "The memory in full: its story, date, era, place, people, tags, who added it and when."],
    ["memories/…/photos/", "The original photographs, not resized copies."],
    ["memories/…/audio/", "The original voice recordings."],
    ["memories/…/transcripts/", "A written copy of each recording, where one was made."],
    ["reminders.md / reminders.csv", "Every reminder with its time, how it repeats, and whether it has been done."],
    ["routines.md", "The familiar shape of the day and the steps in each routine."],
    ["priority-board.md", "What needed a caregiver's attention, with its owner and state."],
    ["people-and-places.md", "Everyone and everywhere named across the memories, with how often they appear."],
    ["activity-history.csv", "The recorded history of the care space: what changed, by whom, and when."],
    ["care-observations.csv", "What a caregiver noticed about the person's day, with the date they noticed it."],
    ["functioning-history.csv", "How much help everyday activities needed, day by day."],
    ["activities-taken-part-in.csv", "The activities the person did, when, and how much help each one took. Never scored."],
    ["addresses.csv", "The addresses the family keeps, with the date each was last checked."],
    ["responsibilities.csv", "Caring tasks asked of family members, and where each one ended up."],
    ["story-requests.csv", "Stories, photographs and voice messages the family asked each other for."],
  ];

  const countLines = [
    ["Memories", counts.memories],
    ["Photographs", counts.photos],
    ["Voice recordings", counts.audio],
    ["Transcripts", counts.transcripts],
    ["Reminders", counts.reminders],
    ["Routines", counts.routines],
    ["Priority items", counts.priority],
    ["Tags", counts.tags],
    ["People named", counts.people],
    ["Places named", counts.places],
    ["Members", counts.members],
    ["Activity entries", counts.activity],
    ["Caregiver observations", counts.care_observations],
    ["Daily functioning records", counts.functioning_records],
    ["Activities taken part in", counts.activity_sessions],
    ["Addresses", counts.addresses],
    ["Responsibilities", counts.responsibilities],
    ["Story requests", counts.story_requests],
  ];

  const mediaNote =
    warnings.length === 0
      ? "Every photograph and recording in this care space was included at its original size.\n"
      : `**${warnings.length} item(s) could not be included.** They are listed in \`media-notes.md\` with the reason. Nothing was left out silently.\n`;

  return `# ${spaceName} — an export of your care space

Prepared for ${requestedBy} on ${readableTimestamp(generatedAt)}.
${patientName ? `This care space is about ${patientName}.` : ""}
Times are shown in UTC; the care space itself uses ${timezone || "UTC"}.

## What is in this export

| Item | Count |
| --- | --- |
${countLines.map(([label, value]) => `| ${label} | ${value ?? 0} |`).join("\n")}

${mediaNote}
## How it is organised

| Path | What it holds |
| --- | --- |
${folderLines.map(([path, description]) => `| \`${path}\` | ${description} |`).join("\n")}

## How to read it

The \`.md\` files are plain text — any text editor opens them, and the formatting
stays readable even if it is not rendered. The \`.csv\` files open in a
spreadsheet. Photographs and recordings are the original files exactly as they
were stored, with their original names preserved in a numbered order.

## What is not included

- The audit and activity history is included, but notification messages, push
  subscription details and machine logs about AI requests are not: they describe
  the app's operation rather than the person's life.
- Photographs or recordings that could not be retrieved are listed in
  \`media-notes.md\` rather than dropped.
- Nothing in this export is a link that expires. Every file it names is inside
  the archive.
`;
}

export function buildMemoryDoc(memory, assets) {
  const photos = assets.filter((asset) => asset.kind !== "audio");
  const audio = assets.filter((asset) => asset.kind === "audio");
  const transcripts = assets.filter((asset) => asset.kind === "audio" && asset.transcript);

  const details = [
    bullet("When", memory.memory_date),
    bullet("Era", memory.era),
    bullet("Place", memory.place),
    bullet("People", (memory.people || []).join(", ")),
    bullet("Tags", (memory.tags || []).join(", ")),
    bullet("Added by", memory.created_by_name),
    bullet("Added on", readableTimestamp(memory.created_date)),
    bullet("Last changed", readableTimestamp(memory.updated_date)),
    bullet("Identifier", memory.id),
    bullet("Written with AI help", memory.ai_generated ? "Yes — reviewed by a person before it was saved" : ""),
    memory.archived
      ? bullet("Archived", `${readableTimestamp(memory.archived_at)}${memory.archived_by_name ? ` by ${memory.archived_by_name}` : ""}`)
      : "",
  ]
    .filter(Boolean)
    .join("");

  const photoSection = photos.length
    ? `\n## Photographs (${photos.length})\n\n${photos
        .map(
          (photo, index) =>
            `${index + 1}. \`photos/${photo.file_name}\`${photo.caption ? ` — ${photo.caption}` : ""}`,
        )
        .join("\n")}\n`
    : "";

  const audioSection = audio.length
    ? `\n## Recordings (${audio.length})\n\n${audio
        .map(
          (clip, index) =>
            `${index + 1}. \`audio/${clip.file_name}\`${clip.duration_seconds ? ` (${clip.duration_seconds}s)` : ""}${
              clip.caption ? ` — ${clip.caption}` : ""
            }`,
        )
        .join("\n")}\n`
    : "";

  const transcriptSection = transcripts.length
    ? `\n## What was said\n\n${transcripts
        .map(
          (clip) =>
            `### \`audio/${clip.file_name}\`\n\n${clip.transcript}\n`,
        )
        .join("\n")}\n`
    : "";

  return `# ${memory.title}

${details}
${memory.body ? `\n---\n\n${memory.body}\n` : "\n_No written story was added._\n"}${photoSection}${audioSection}${transcriptSection}`;
}

export function buildRemindersDoc(rows) {
  if (!rows.length) return "# Reminders\n\nThis care space has no reminders.\n";
  const body = rows
    .map((row) =>
      [
        `## ${row.title}`,
        "",
        bullet("Time", row.time),
        bullet("Repeats", row.schedule),
        bullet("Priority", row.priority),
        bullet("Note", row.note),
        bullet("Active", row.active ? "Yes" : "No — paused"),
        bullet("Last sent", row.last_delivered_on),
        bullet("Last marked done", row.last_acknowledged_on),
        bullet("Put off until", row.snoozed_until),
        bullet("Set aside for", row.dismissed_on),
        bullet("Added by", row.created_by_name),
        bullet("Added on", readableTimestamp(row.created_date)),
        row.archived ? bullet("Archived", readableTimestamp(row.archived_at)) : "",
        bullet("Identifier", row.id),
      ]
        .filter(Boolean)
        .join("")
        .trimEnd(),
    )
    .join("\n\n");
  return `# Reminders\n\n${rows.length} reminder(s), with how each one repeats and what has been done.\n\n${body}\n`;
}

export function buildRemindersCsv(rows) {
  return toCsv(
    [
      "Title",
      "Time",
      "Repeats",
      "Priority",
      "Active",
      "Note",
      "Last sent",
      "Last marked done",
      "Put off until",
      "Set aside for",
      "Added by",
      "Added",
      "Archived",
      "Identifier",
    ],
    rows.map((row) => [
      row.title,
      row.time,
      row.schedule,
      row.priority,
      row.active ? "yes" : "no",
      row.note,
      row.last_delivered_on,
      row.last_acknowledged_on,
      row.snoozed_until,
      row.dismissed_on,
      row.created_by_name,
      readableTimestamp(row.created_date),
      row.archived ? "yes" : "",
      row.id,
    ]),
  );
}

export function buildRoutinesDoc(rows) {
  if (!rows.length) return "# Routines\n\nThis care space has no routines.\n";
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const body = rows
    .map((row) => {
      const when = (row.days_of_week || []).length
        ? (row.days_of_week || []).map((day) => days[day] || "").filter(Boolean).join(", ")
        : "Every day";
      const steps = (row.steps || []).map((step, index) => `${index + 1}. ${step.label}`).join("\n");
      return [
        `## ${row.name}`,
        "",
        bullet("Time", row.time_of_day),
        bullet("Days", when),
        bullet("Description", row.description),
        bullet("Active", row.active === false ? "No — paused" : "Yes"),
        steps ? `\n${steps}` : "",
      ]
        .filter(Boolean)
        .join("")
        .trimEnd();
    })
    .join("\n\n");
  return `# Routines\n\n${body}\n`;
}

export function buildPriorityDoc(rows) {
  if (!rows.length) return "# Priority board\n\nNothing was on the priority board.\n";
  const body = rows
    .map((row) =>
      [
        `## ${row.title}`,
        "",
        bullet("Level", row.level),
        bullet("State", row.status),
        bullet("Detail", row.detail),
        bullet("Owner", row.owner_name),
        bullet("Due", row.due_date),
        bullet("Added by", row.created_by_name),
        bullet("Added on", readableTimestamp(row.created_date)),
        bullet("Completed", row.completed_at ? `${readableTimestamp(row.completed_at)} by ${row.completed_by_name || "a member"}` : ""),
        row.archived ? bullet("Archived", readableTimestamp(row.archived_at)) : "",
      ]
        .filter(Boolean)
        .join("")
        .trimEnd(),
    )
    .join("\n\n");
  return `# Priority board\n\n${body}\n`;
}

export function buildPeopleDoc(memories, tags) {
  const people = new Map();
  const places = new Map();
  memories.forEach((memory) => {
    (memory.people || []).forEach((person) => {
      const key = String(person || "").trim();
      if (!key) return;
      people.set(key, (people.get(key) || 0) + 1);
    });
    const place = String(memory.place || "").trim();
    if (place) places.set(place, (places.get(place) || 0) + 1);
  });

  const listing = (map, label, empty) => {
    const entries = [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!entries.length) return `${empty}\n`;
    return `${entries.map(([name, count]) => `- **${name}** — in ${count} memor${count === 1 ? "y" : "ies"}`).join("\n")}\n`;
  };

  return `# People and places

Everyone and everywhere named across the memories in this care space, gathered
from the memories themselves.

## People

${listing(people, "people", "No people were named in any memory.")}
## Places

${listing(places, "places", "No places were named in any memory.")}
## Tags

${tags.length ? tags.map((tag) => `- ${tag}`).join("\n") : "No tags were used."}
`;
}

export function buildActivityCsv(rows) {
  return toCsv(
    ["When", "Action", "About", "Summary", "Who"],
    rows.map((row) => [
      readableTimestamp(row.created_date),
      row.action,
      row.resource_type,
      row.summary,
      row.actor_email || row.actor_role || "",
    ]),
  );
}

export function buildMediaNotes(warnings) {
  if (!warnings.length) return "";
  return `# Media that could not be included

${warnings.length} file(s) could not be retrieved when this export was made.
They are still stored in Demean and were not deleted — only this copy is
missing them. Each line names the file and the reason.

${warnings.map((warning) => `- ${warning.memory ? `**${warning.memory}** — ` : ""}${warning.name}: ${warning.reason}`).join("\n")}
`;
}