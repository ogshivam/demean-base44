import { signFile } from "@/lib/server/access.server";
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

  const [memoryPage, assetPage, reminderPage, routinePage, priorityPage, tagPage, memberPage, profilePage, consentPage, activityPage, contactPage, healthPage] =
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