import { signFile } from "@/lib/server/access.server";
import { describeFunctioning } from "@/lib/functioning-summary";
import { isAppStorageUrl } from "@/lib/server/storage.server";
import { createZip } from "@/lib/server/zip.server";
import { describeRecurrence } from "@/lib/recurrence";
import { formatTime12 } from "@/lib/datetime";
import {
  buildActivityCsv,
  buildMediaNotes,
  buildMemoryDoc,
  buildPeopleDoc,
  buildPriorityDoc,
  buildReadme,
  buildRemindersCsv,
  buildRemindersDoc,
  buildRoutinesDoc,
  readableDate,
  readableTimestamp,
  slugify,
  toCsv,
} from "@/lib/export-format";

/**
 * Assembling the archive. The rules that matter:
 *
 * - Media are fetched at their original bytes, never resized or replaced by a
 *   link that could expire.
 * - A file that cannot be read is written into `media-notes.md` with its
 *   reason; the export never quietly shrinks.
 * - Everything is read through the caller's care space, so an export can only
 *   ever contain that care space.
 */

const MAX_MEDIA_BYTES = 45 * 1024 * 1024;
const MAX_MEDIA_FILES = 250;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

const EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/gif": "gif",
  "audio/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
};

/**
 * What the bytes actually are, which is not always what they are called.
 *
 * Measured on a real export: a photograph arrived as
 * `01-on-the-church-steps.png` holding JPEG data, because the name and the
 * stored content type both said PNG and only the file disagreed. The archive
 * promises "the original files", so the name has to match what is inside;
 * sniffing is the only source here that cannot be wrong.
 */
function sniff(bytes) {
  if (!bytes || bytes.length < 12) return "";
  const b = bytes;
  const ascii = (start, text) => [...text].every((ch, i) => b[start + i] === ch.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && ascii(1, "PNG")) return "png";
  if (ascii(0, "GIF8")) return "gif";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "webp";
  if (ascii(0, "RIFF") && ascii(8, "WAVE")) return "wav";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  if (ascii(4, "ftyp")) return ascii(8, "M4A") ? "m4a" : "mp4";
  if (ascii(0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "mp3";
  if (ascii(0, "OggS")) return "ogg";
  return "";
}

function extensionFor(uri, contentType, bytes) {
  const sniffed = sniff(bytes);
  if (sniffed) return sniffed;
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (EXTENSIONS[type]) return EXTENSIONS[type];
  const match = /\.([a-z0-9]{2,5})(?:$|\?)/i.exec(String(uri || ""));
  return match ? match[1].toLowerCase() : "bin";
}

async function readMedia(base44, uri) {
  // Only our own storage is ever fetched: a member-supplied link is not a fetch target.
  const stored = String(uri || "");
  if (/^https?:\/\//i.test(stored) && !isAppStorageUrl(stored)) {
    throw new Error("this file is not stored in Demean's own storage");
  }
  const url = await signFile(base44, stored, 900);
  if (!url) throw new Error("no link could be created");
  const response = await fetch(url);
  if (!response.ok) throw new Error(`the file could not be read (${response.status})`);
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_FILE_BYTES) throw new Error("the file is larger than 20 MB");
  return { bytes: new Uint8Array(buffer), contentType: response.headers.get("content-type") || "" };
}

const isAudio = (asset) => asset.kind === "audio";

export async function buildExport(base44, access) {
  const db = base44.asServiceRole.entities;
  const spaceId = access.space.id;

  const [memoryPage, assetPage, reminderPage, routinePage, priorityPage, tagPage, memberPage, profilePage, consentPage, activityPage, contactPage, healthPage, observationPage, functioningActivityPage, functioningLogPage, activitySessionPage, addressPage, responsibilityPage, storyRequestPage] =
    await Promise.all([
      db.Memory.filter({ care_space_id: spaceId }, { sort: "created_date", limit: 500 }),
      db.MemoryAsset.filter({ care_space_id: spaceId }, { sort: "position", limit: 800 }),
      db.Reminder.filter({ care_space_id: spaceId }, { sort: "time_of_day", limit: 500 }),
      db.Routine.filter({ care_space_id: spaceId }, { sort: "time_of_day", limit: 200 }),
      db.PriorityItem.filter({ care_space_id: spaceId }, { sort: "-created_date", limit: 300 }),
      db.Tag.filter({ care_space_id: spaceId }, { limit: 300 }),
      db.Member.filter({ care_space_id: spaceId }, { limit: 100 }),
      db.PatientProfile.filter({ care_space_id: spaceId }, { limit: 1 }),
      db.ConsentRecord.filter({ care_space_id: spaceId }, { limit: 50 }),
      db.AuditLog.filter({ care_space_id: spaceId }, { sort: "-created_date", limit: 1000 }),
      db.TrustedContact.filter({ care_space_id: spaceId }, { sort: "position", limit: 50 }),
      db.HealthInfo.filter({ care_space_id: spaceId }, { sort: "position", limit: 60 }),
      // Caregiver-reported observations and daily functioning history — a
      // caregiver's own record, kept apart from the patient's check-ins,
      // which `buildActivityCsv`/`activity-history.csv` never touches.
      db.CareObservation.filter({ care_space_id: spaceId }, { sort: "-on_date", limit: 500 }),
      db.FunctioningActivity.filter({ care_space_id: spaceId }, { limit: 50 }),
      db.FunctioningLog.filter({ care_space_id: spaceId }, { sort: "-on_date", limit: 2000 }),
    // The activities the person took part in. A data export that leaves these
    // out is incomplete: they are a record of the person's own participation,
    // and nothing else in the archive carries them.
    db.ActivitySession.filter({ care_space_id: spaceId }, { sort: "-started_at", limit: 1000 }),
    // A coverage audit found these in no export at all. An archive that leaves
    // out where the person lives, what the family asked of each other and what
    // was asked for is not the copy this promises.
    db.CareAddress.filter({ care_space_id: spaceId }, { sort: "position", limit: 50 }),
    db.Responsibility.filter({ care_space_id: spaceId }, { sort: "-created_date", limit: 500 }),
    db.StoryRequest.filter({ care_space_id: spaceId }, { sort: "-created_date", limit: 300 }),
    ]);

  const memories = memoryPage.items || [];
  const reminders = reminderPage.items || [];
  const routines = routinePage.items || [];
  const priority = priorityPage.items || [];
  const tags = (tagPage.items || []).map((tag) => tag.label).filter(Boolean);
  const members = memberPage.items || [];
  const profile = (profilePage.items || [])[0] || null;
  const consents = consentPage.items || [];
  const activity = activityPage.items || [];
  const contacts = contactPage.items || [];
  const health = healthPage.items || [];
  const observations = observationPage.items || [];
  const functioningActivities = functioningActivityPage.items || [];
  const functioningLogs = functioningLogPage.items || [];
  const activitySessions = activitySessionPage.items || [];
  const addresses = addressPage.items || [];
  const responsibilities = responsibilityPage.items || [];
  const storyRequests = storyRequestPage.items || [];
  const functioningNames = new Map(functioningActivities.map((activity) => [activity.id, activity.name || ""]));

  const assetsByMemory = new Map();
  (assetPage.items || []).forEach((asset) => {
    if (!asset.file_uri) return;
    const list = assetsByMemory.get(asset.memory_id) || [];
    list.push(asset);
    assetsByMemory.set(asset.memory_id, list);
  });

  const zip = createZip();
  const warnings = [];

  // A page limit that is reached is a truncated archive, and this is a data
  // portability promise: the README used to state the page size as the total,
  // so a space with 600 memories received 500 and was told that was all of
  // them. Say so instead, in the archive itself, where the person reading it
  // will see it.
  const truncation = [
    { what: "memories", got: memories.length, cap: 500 },
    { what: "photographs and recordings", got: (assetPage.items || []).length, cap: 800 },
    { what: "reminders", got: reminders.length, cap: 500 },
    { what: "routines", got: routines.length, cap: 200 },
    { what: "priority board items", got: priority.length, cap: 300 },
    { what: "activity history rows", got: activity.length, cap: 1000 },
    { what: "caregiver observations", got: observations.length, cap: 500 },
    { what: "daily functioning records", got: functioningLogs.length, cap: 2000 },
    { what: "activities taken part in", got: activitySessions.length, cap: 1000 },
  ].filter((row) => row.got >= row.cap);
  for (const row of truncation) {
    warnings.push({
      memory: "",
      name: `All ${row.what}`,
      reason: `this archive holds the first ${row.cap}; there are more in the app, and another export will not reach them`,
    });
  }
  const generatedAt = new Date().toISOString();
  let mediaFiles = 0;
  let mediaBytes = 0;

  const counts = {
    memories: memories.length,
    photos: 0,
    audio: 0,
    transcripts: 0,
    reminders: reminders.length,
    routines: routines.length,
    priority: priority.length,
    tags: tags.length,
    people: 0,
    places: 0,
    members: members.length,
    activity: activity.length,
    care_observations: observations.length,
    functioning_records: functioningLogs.length,
    activity_sessions: activitySessions.length,
    addresses: addresses.length,
    responsibilities: responsibilities.length,
    story_requests: storyRequests.length,
  };

  const usedFolders = new Set();
  const memoryDocs = [];

  for (let index = 0; index < memories.length; index += 1) {
    const memory = memories[index];
    const base = `${String(index + 1).padStart(3, "0")}-${slugify(memory.title, "memory")}`;
    const folder = usedFolders.has(base) ? `${base}-${index + 1}` : base;
    usedFolders.add(folder);

    const assets = [...(assetsByMemory.get(memory.id) || [])].sort(
      (a, b) => (a.position || 0) - (b.position || 0),
    );
    if (!assets.some((asset) => !isAudio(asset)) && memory.cover_file_uri) {
      assets.unshift({ file_uri: memory.cover_file_uri, kind: "image", caption: "Cover photograph" });
    }

    const photos = [];
    const clips = [];
    let photoIndex = 0;
    let audioIndex = 0;

    for (const asset of assets) {
      const audio = isAudio(asset);
      const position = audio ? ++audioIndex : ++photoIndex;
      const label = slugify(asset.caption || (audio ? "recording" : "photograph"), audio ? "recording" : "photograph");
      const stem = `${String(position).padStart(2, "0")}-${label}`;

      if (mediaFiles >= MAX_MEDIA_FILES || mediaBytes >= MAX_MEDIA_BYTES) {
        warnings.push({
          memory: memory.title,
          name: audio ? `Recording ${position}` : `Photograph ${position}`,
          reason: `left out because this export reached its ${MAX_MEDIA_FILES}-file / 45 MB limit`,
        });
        continue;
      }

      try {
        const { bytes, contentType } = await readMedia(base44, asset.file_uri);
        if (mediaBytes + bytes.length > MAX_MEDIA_BYTES) {
          warnings.push({
            memory: memory.title,
            name: audio ? `Recording ${position}` : `Photograph ${position}`,
            reason: "left out because this export reached its 45 MB limit",
          });
          continue;
        }
        const fileName = `${stem}.${extensionFor(asset.file_uri, contentType, bytes)}`;
        zip.add(`memories/${folder}/${audio ? "audio" : "photos"}/${fileName}`, bytes);
        mediaBytes += bytes.length;
        mediaFiles += 1;

        if (audio) {
          counts.audio += 1;
          clips.push({
            kind: "audio",
            file_name: fileName,
            caption: asset.caption || "",
            duration_seconds: asset.duration_seconds,
            transcript: asset.transcript || "",
          });
          if (asset.transcript) {
            counts.transcripts += 1;
            zip.add(`memories/${folder}/transcripts/${stem}.txt`, `${asset.transcript}\n`);
          }
        } else {
          counts.photos += 1;
          photos.push({ kind: "image", file_name: fileName, caption: asset.caption || "" });
        }
      } catch (error) {
        warnings.push({
          memory: memory.title,
          name: audio ? `Recording ${position}` : `Photograph ${position}`,
          reason: error?.message || "could not be read",
        });
      }
    }

    const doc = buildMemoryDoc(
      { ...memory, archived_at: memory.archived_at },
      [...photos, ...clips],
    );
    memoryDocs.push({ folder, title: memory.title, doc });
  }

  const reminderRows = reminders.map((reminder) => ({
    id: reminder.id,
    title: reminder.title,
    time: formatTime12(reminder.time_of_day || ""),
    schedule: describeRecurrence(reminder),
    priority: reminder.priority || "normal",
    active: reminder.active !== false,
    note: reminder.note || "",
    last_delivered_on: reminder.last_delivered_on || "",
    last_acknowledged_on: reminder.last_acknowledged_on || "",
    snoozed_until: readableTimestamp(reminder.snoozed_until),
    dismissed_on: reminder.dismissed_on || "",
    created_by_name: reminder.created_by_name || "",
    created_date: reminder.created_date,
    archived: !!reminder.archived,
    archived_at: reminder.archived_at,
  }));

  memoryDocs.forEach(({ folder, doc }) => zip.add(`memories/${folder}/memory.md`, doc));

  const people = new Set();
  const places = new Set();
  memories.forEach((memory) => {
    (memory.people || []).forEach((person) => person && people.add(String(person).trim()));
    if (memory.place) places.add(String(memory.place).trim());
  });
  counts.people = people.size;
  counts.places = places.size;

  zip.add("README.md", buildReadme({
    spaceName: access.space.name || "Care space",
    patientName: profile?.preferred_name || profile?.full_name || "",
    timezone: access.space.timezone,
    requestedBy: access.member.full_name || access.member.email || "a member",
    generatedAt,
    counts,
    warnings,
  }));

  zip.add(
    "care-space.json",
    JSON.stringify(
      {
        exported_at: generatedAt,
        exported_by: {
          name: access.member.full_name || "",
          role: access.role,
        },
        care_space: {
          id: access.space.id,
          name: access.space.name || "",
          timezone: access.space.timezone || "UTC",
          status: access.space.status || "active",
          created: access.space.created_date || "",
        },
        patient: profile
          ? {
              preferred_name: profile.preferred_name || "",
              full_name: profile.full_name || "",
              birth_year: profile.birth_year || null,
              home_town: profile.home_town || "",
              about: profile.about || "",
              home_address: profile.home_address || "",
              address_reviewed_at: profile.address_reviewed_at || "",
            }
          : null,
        trusted_contacts: contacts.map((contact) => ({
          name: contact.name || "",
          relation: contact.relation || "",
          phone: contact.phone || "",
          authority: contact.authority || "",
          note: contact.note || "",
          patient_visible: contact.patient_visible !== false,
          reviewed_at: contact.reviewed_at || "",
          archived: !!contact.archived,
        })),
        health: health.map((fact) => ({
          kind: fact.kind || "",
          title: fact.title || "",
          detail: fact.detail || "",
          patient_visible: fact.patient_visible !== false,
          reviewed_at: fact.reviewed_at || "",
          archived: !!fact.archived,
        })),
        members: members.map((member) => ({
          name: member.full_name || "",
          email: member.email || "",
          role: member.role,
          status: member.status || "active",
          joined: member.joined_at || "",
        })),
        consent_records: consents.map((record) => ({
          subject: record.subject_name || "",
          capacity: record.capacity || "",
          granted: !!record.granted,
          scope: record.scope || "",
          recorded_at: record.recorded_at || record.created_date || "",
          withdrawn_at: record.withdrawn_at || "",
        })),
        contents: counts,
      },
      null,
      2,
    ),
  );

  zip.add("reminders.md", buildRemindersDoc(reminderRows));
  zip.add("reminders.csv", buildRemindersCsv(reminderRows));
  zip.add("routines.md", buildRoutinesDoc(routines.map((routine) => ({
    name: routine.name,
    time_of_day: routine.time_of_day,
    days_of_week: routine.days_of_week || [],
    description: routine.description || "",
    steps: routine.steps || [],
    active: routine.active,
  }))));
  zip.add("priority-board.md", buildPriorityDoc(priority.map((item) => ({
    title: item.title,
    level: item.level || "normal",
    status: item.status || "open",
    detail: item.detail || "",
    owner_name: item.owner_name || "",
    due_date: item.due_date || "",
    created_by_name: item.created_by_name || "",
    created_date: item.created_date,
    completed_at: item.completed_at || "",
    completed_by_name: item.completed_by_name || "",
    archived: !!item.archived,
    archived_at: item.archived_at || "",
  }))));
  zip.add("people-and-places.md", buildPeopleDoc(memories, tags));
  zip.add("activity-history.csv", buildActivityCsv(activity));

  // Caregiver-reported, kept in their own files — never merged with the
  // patient's own check-ins, which live in activity-history.csv instead.
  zip.add(
    "care-observations.csv",
    toCsv(
      ["Date", "Memory concern", "Communication", "Mood", "Sleep", "Appetite", "Mobility", "Everyday functioning", "Assistance needed", "Context", "Recorded by"],
      observations.map((row) => [
        row.on_date || "",
        row.memory_concern || "",
        row.communication || "",
        row.mood || "",
        row.sleep || "",
        row.appetite || "",
        row.mobility || "",
        row.functioning || "",
        row.assistance_needed || "",
        row.context || "",
        row.created_by_name || "",
      ]),
    ),
  );
  zip.add(
    "addresses.csv",
    toCsv(
      ["Label", "Address", "Reviewed", "Visible to the patient", "Archived"],
      addresses.map((row) => [
        row.label || "",
        row.address || "",
        row.reviewed_at ? readableTimestamp(row.reviewed_at) : "",
        row.patient_visible === false ? "no" : "yes",
        row.archived ? "yes" : "no",
      ]),
    ),
  );
  zip.add(
    "responsibilities.csv",
    toCsv(
      ["Asked", "Title", "Detail", "Asked of", "Asked by", "Due", "State", "Completed", "Note"],
      responsibilities.map((row) => [
        readableTimestamp(row.created_date),
        row.title || "",
        row.detail || "",
        row.assigned_name || "",
        row.requested_by_name || "",
        row.due_date || "",
        row.status || "",
        row.completed_at ? readableTimestamp(row.completed_at) : "",
        row.completion_note || "",
      ]),
    ),
  );
  zip.add(
    "story-requests.csv",
    toCsv(
      ["Asked", "What was asked for", "Kind", "Asked of", "Asked by", "Note", "State"],
      storyRequests.map((row) => [
        readableTimestamp(row.created_date),
        row.title || "",
        row.kind || "",
        row.target_name || "",
        row.requested_by_name || "",
        row.note || "",
        row.status || "",
      ]),
    ),
  );
  zip.add(
    "activities-taken-part-in.csv",
    toCsv(
      ["Started", "Ended", "Activity", "Difficulty", "Took part", "Finished", "Stopped early", "Help given", "Recorded by"],
      activitySessions.map((row) => [
        readableTimestamp(row.started_at),
        row.ended_at ? readableTimestamp(row.ended_at) : "",
        row.activity_label || row.activity_key || "",
        row.difficulty || "",
        row.participated === false ? "no" : "yes",
        row.completed ? "yes" : "no",
        row.stopped_early ? "yes" : "no",
        row.assistance_given || "",
        row.created_by_name || "",
      ]),
    ),
  );
  zip.add(
    "functioning-history.csv",
    toCsv(
      ["Date", "Activity", "Status", "Note", "Recorded by"],
      functioningLogs.map((row) => [
        row.on_date || "",
        functioningNames.get(row.activity_id) || "",
        row.status || "",
        row.note || "",
        row.created_by_name || "",
      ]),
    ),
  );

  const mediaNotes = buildMediaNotes(warnings);
  if (mediaNotes) zip.add("media-notes.md", mediaNotes);

  const bytes = zip.finish();
  const fileName = `demean-${slugify(access.space.name, "care-space")}-${readableDate(generatedAt)}.zip`;

  return {
    bytes,
    fileName,
    counts,
    warnings,
    mediaFiles,
    mediaBytes,
    mediaSkipped: warnings.length,
  };
}

/**
 * C6: a consultation report, built on the same read helpers as the export —
 * `signFile`, `toCsv`-shaped sections, the care space scoping — but a single
 * readable document instead of an archive. Every section is only filled in
 * when `access.can(...)` allows it, so a restricted caregiver who could not
 * read a resource directly cannot read it here either. "Shared check-ins
 * only" is the same `{ shared: true }` query `listCheckIns` uses — never the
 * patient's private ones, and never anything from `VoiceCheckIn`, which has
 * no sharing flag of its own.
 */
export async function buildConsultationReport(base44, access, { from, to, questions }) {
  const db = base44.asServiceRole.entities;
  const spaceId = access.space.id;
  const range = { care_space_id: spaceId, on_date: { $gte: from, $lte: to } };

  const mayCheckins = access.can("checkins", "view");
  const mayObservations = access.can("observations", "view");
  const mayRoutines = access.can("routines", "view");
  const mayReminders = access.can("reminders", "view");
  const mayHealth = access.can("health", "view");

  const [checkinPage, routineLogPage, routinePage, reminderPage, observationPage, functioningLogPage, functioningActivityPage, healthPage, profilePage] =
    await Promise.all([
      mayCheckins ? db.CheckIn.filter({ ...range, shared: true }, { sort: "-on_date", limit: 500 }) : { items: [] },
      mayRoutines ? db.RoutineLog.filter(range, { sort: "-on_date", limit: 1000 }) : { items: [] },
      mayRoutines ? db.Routine.filter({ care_space_id: spaceId, archived: { $ne: true } }, { limit: 200 }) : { items: [] },
      mayReminders ? db.Reminder.filter({ care_space_id: spaceId }, { limit: 500 }) : { items: [] },
      // Caregiver concerns and functioning history are gated on `observations`,
      // the same grant `listCareObservations`/`listFunctioningLogs` require.
      // Without this, a caregiver holding `export` but not `observations` could
      // read both through the report after being refused them directly —
      // the `getConsultationReport` patient exclusion in exports.js is a
      // separate, additional check, not a substitute for this one.
      mayObservations ? db.CareObservation.filter(range, { sort: "-on_date", limit: 500 }) : { items: [] },
      mayObservations ? db.FunctioningLog.filter(range, { sort: "-on_date", limit: 2000 }) : { items: [] },
      mayObservations ? db.FunctioningActivity.filter({ care_space_id: spaceId, active: true }, { limit: 50 }) : { items: [] },
      mayHealth ? db.HealthInfo.filter({ care_space_id: spaceId, archived: { $ne: true } }, { limit: 60 }) : { items: [] },
      db.PatientProfile.filter({ care_space_id: spaceId }, { limit: 1 }),
    ]);

  const checkins = checkinPage.items || [];
  const routineLogs = routineLogPage.items || [];
  const routines = routinePage.items || [];
  const reminders = reminderPage.items || [];
  const observations = observationPage.items || [];
  const functioningLogs = functioningLogPage.items || [];
  const functioningActivities = functioningActivityPage.items || [];
  const health = healthPage.items || [];
  const profile = (profilePage.items || [])[0] || null;
  const routineNames = new Map(routines.map((routine) => [routine.id, routine.name || "A routine"]));

  const lines = [];
  lines.push(`# Consultation report`);
  lines.push(`Prepared ${readableDate(new Date().toISOString())} for ${profile?.preferred_name || profile?.full_name || "the person being cared for"}.`);
  lines.push(`Date range: ${from} to ${to}.`);
  lines.push("This is a record of what was observed and reported, with its source and date. Nothing here is a diagnosis, a score or a prediction.");

  lines.push("\n## Shared check-ins");
  lines.push(
    mayCheckins
      ? checkins.length
        ? checkins.map((row) => `- ${row.on_date}: mood reported as "${row.mood || "not said"}"${row.note ? ` — "${row.note}"` : ""}.`).join("\n")
        : "No check-ins were shared with the family in this range."
      : "Not available: this caregiver does not have permission to view check-ins.",
  );

  lines.push("\n## Routine and reminder history");
  if (mayRoutines) {
    const done = routineLogs.filter((log) => log.status === "done");
    lines.push(`${done.length} of ${routineLogs.length} marked routine entries were marked complete between ${from} and ${to}.`);
    lines.push(
      done
        .slice(0, 100)
        .map((log) => `- ${log.on_date}: ${routineNames.get(log.routine_id) || "A routine"} marked complete.`)
        .join("\n") || "No routines were marked complete in this range.",
    );
  } else {
    lines.push("Not available: this caregiver does not have permission to view routines.");
  }
  lines.push(
    mayReminders
      ? `${reminders.length} reminders are on record for this care space.`
      : "Not available: this caregiver does not have permission to view reminders.",
  );

  lines.push("\n## Daily functioning");
  const functioning = mayCheckins ? describeFunctioning(functioningActivities, functioningLogs, { from, to }) : [];
  if (mayCheckins) {
    lines.push(
      functioning.length
        ? functioning.map((item) => `- ${item.text}`).join("\n")
        : "No functioning activities have been set up for this care space.",
    );
  } else {
    lines.push("Not available: this caregiver does not have permission to view check-ins.");
  }

  lines.push("\n## Caregiver concerns");
  lines.push(
    !mayCheckins
      ? "Not available: this caregiver does not have permission to view check-ins."
      : observations.length
      ? observations
          .map((row) =>
            [
              row.memory_concern && `memory: ${row.memory_concern}`,
              row.communication && `communication: ${row.communication}`,
              row.mood && `mood: ${row.mood}`,
              row.sleep && `sleep: ${row.sleep}`,
              row.appetite && `appetite: ${row.appetite}`,
              row.mobility && `mobility: ${row.mobility}`,
              row.functioning && `everyday functioning: ${row.functioning}`,
              row.assistance_needed && `assistance needed: ${row.assistance_needed}`,
              row.context && `context: ${row.context}`,
            ]
              .filter(Boolean)
              .join("; "),
          )
          .filter(Boolean)
          .map((text, index) => `- ${observations[index].on_date} (recorded by ${observations[index].created_by_name || "a caregiver"}): ${text}`)
          .join("\n")
      : "No caregiver observations were recorded in this range.",
  );

  lines.push("\n## Selected health information");
  lines.push(
    mayHealth
      ? health.length
        ? health.map((row) => `- ${row.kind || "note"}: ${row.title || ""}${row.detail ? ` — ${row.detail}` : ""}`).join("\n")
        : "No health information is on record."
      : "Not available: this caregiver does not have permission to view health information.",
  );

  lines.push("\n## Questions for the appointment");
  lines.push((questions || []).length ? questions.map((question) => `- ${question}`).join("\n") : "None noted.");

  return {
    markdown: lines.join("\n\n"),
    counts: {
      checkins: checkins.length,
      routine_entries: routineLogs.length,
      reminders: reminders.length,
      functioning_activities: functioning.length,
      observations: observations.length,
      health: health.length,
    },
  };
}