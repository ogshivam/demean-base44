import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ensureTags } from "@/lib/fns/memories";
import { audit, fail, requireMember } from "@/lib/server/access.server";
import { overAiLimit, recordAiJob } from "@/lib/server/ai-job.server";
import { LANGUAGES, answerInLanguage, understandAnyLanguage } from "@/lib/languages";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}(-\d{2}-\d{2})?$/;
const MAX_TAGS = 6;
const MAX_PEOPLE = 4;

/** Names the text itself uses, never a guess, and never one already recorded. */
function cleanNames(values, existing) {
  const seen = new Set((existing || []).map((name) => String(name).toLowerCase()));
  const out = [];
  for (const raw of values || []) {
    const name = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_PEOPLE) break;
  }
  return out;
}

/** Suggestions may only add tags; anything already there is left alone. */
function cleanTags(values, existing) {
  const seen = new Set((existing || []).map((tag) => String(tag).toLowerCase()));
  const out = [];
  for (const raw of values || []) {
    const tag = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 30);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

function shape(row) {
  return {
    id: row.id,
    tags: row.suggested_tags || [],
    people: row.suggested_people || [],
    place: row.suggested_place || "",
    date: row.suggested_date || "",
    reminder: row.suggested_reminder_title
      ? {
          title: row.suggested_reminder_title,
          time_of_day: row.suggested_reminder_time || "",
          note: row.suggested_reminder_note || "",
        }
      : null,
    sources: row.source_references || [],
    status: row.status,
  };
}

/** A suggestion is only ever about a memory in the actor's own care space. */
async function ownedMemory(db, access, memoryId) {
  const memory = await db.Memory.get(memoryId).catch(() => null);
  if (!memory || memory.care_space_id !== access.space.id || memory.archived === true) throw fail(404, "That memory could not be found.");
  // A caregiver-only memory is not the patient's to see, and neither is
  // anything a model wrote about it. Every suggestion endpoint comes through
  // here, so the rule lives here rather than at four call sites.
  if (access.role === "patient" && memory.visibility === "caregiver") throw fail(404, "That memory could not be found.");
  return memory;
}

async function ownedSuggestion(db, access, suggestionId) {
  const suggestion = await db.AISuggestion.get(suggestionId).catch(() => null);
  if (!suggestion || suggestion.care_space_id !== access.space.id) {
    throw fail(404, "That suggestion could not be found.");
  }
  return suggestion;
}

export const listSuggestions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;
    await ownedMemory(db, access, data.memory_id);

    const page = await db.AISuggestion.filter(
      { care_space_id: access.space.id, memory_id: data.memory_id, status: "proposed" },
      { sort: "-created_date", limit: 5 },
    );
    return { items: (page.items || []).map(shape), can_apply: access.can("memories", "edit") };
  });

/**
 * Proposes tags and, only when the text describes one, a daily reminder.
 * (It creates a Reminder, not a Routine. This comment said routine for a
 * long time, and so did the status doc.)
 * It reads one memory from this care space and writes nothing but the proposal.
 */
export const suggestForMemory = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ memory_id: z.string().min(1).max(80), language: z.enum(LANGUAGES).default("en") }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const memory = await ownedMemory(db, access, data.memory_id);

    // Organising a memory spends the owner's AI credits. Holding the edit
    // permission is not a licence to spend them in a loop.
    if (await overAiLimit(base44, access, context.user.id, "suggestion")) {
      throw fail(429, "That has been asked for a few times in the last hour. Please try again a little later.");
    }

    const details = [
      `Title: ${memory.title}`,
      memory.memory_date ? `When: ${memory.memory_date}` : "",
      memory.era ? `Era: ${memory.era}` : "",
      memory.place ? `Where: ${memory.place}` : "",
      memory.people?.length ? `People: ${memory.people.join(", ")}` : "",
      memory.body ? `Story: ${memory.body}` : "",
      memory.tags?.length ? `Tags it already has: ${memory.tags.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: [
        "You help a family organise memories inside Demean, an app for a person living with dementia.",
        "You may use ONLY the memory below. Never invent a name, place, date or event.",
        // The memory itself may have been written in any of the three, and the
        // tags and reminder title are read back on screen, so both halves of
        // the instruction are needed here.
        understandAnyLanguage(),
        answerInLanguage(data.language),
        "",
        "1. Propose up to six short tags drawn from the text: people, places, seasons, objects, feelings.",
        "   Each tag is one or two plain words. Never repeat a tag it already has.",
        "2. Decide whether the text describes something that happens every day at a particular time.",
        "   Only then give a short reminder title (max 60 characters), a 24-hour time such as 09:00,",
        "   and one short sentence of detail. Otherwise return empty strings for all three.",
        "3. If the text names people, list up to four of those names exactly as written.",
        "   If it names a place, give that place. If it states a date or a year, give it as",
        "   YYYY-MM-DD or YYYY. Never guess any of these: when the text does not say it, leave it empty.",
        "",
        "Return only the JSON.",
        "",
        details,
      ].join("\n"),
      response_json_schema: {
        type: "object",
        properties: {
          tags: { type: "array", items: { type: "string" } },
          people: { type: "array", items: { type: "string" } },
          place: { type: "string" },
          date: { type: "string" },
          reminder: {
            type: "object",
            properties: {
              title: { type: "string" },
              time_of_day: { type: "string" },
              note: { type: "string" },
            },
            required: ["title", "time_of_day", "note"],
          },
        },
        required: ["tags", "people", "place", "date", "reminder"],
      },
    });

    const tags = cleanTags(result?.tags, memory.tags);
    const reminderTitle = String(result?.reminder?.title || "").trim().slice(0, 120);
    const reminderTime = String(result?.reminder?.time_of_day || "").trim();
    const hasReminder = !!reminderTitle && TIME_RE.test(reminderTime);
    const people = cleanNames(result?.people, memory.people);
    const place = String(result?.place || "").trim().slice(0, 120);
    const date = String(result?.date || "").trim();
    // A place or a date is only proposed where the memory has none — an
    // existing one is never overwritten by a suggestion.
    const hasPlace = !!place && !memory.place;
    const hasDate = DATE_RE.test(date) && !memory.memory_date;

    if (!tags.length && !hasReminder && !people.length && !hasPlace && !hasDate) {
      throw fail(400, "There was nothing new to suggest for this memory.");
    }

    // One live proposal per memory, so the review stays a single decision.
    await db.AISuggestion.updateMany(
      { care_space_id: access.space.id, memory_id: memory.id, status: "proposed" },
      { $set: { status: "dismissed" } },
    ).catch(() => null);

    const created = await db.AISuggestion.create({
      care_space_id: access.space.id,
      memory_id: memory.id,
      requested_by: context.user.id,
      job_type: "organisation",
      status: "proposed",
      suggested_tags: tags,
      suggested_people: people,
      suggested_place: hasPlace ? place : "",
      suggested_date: hasDate ? date : "",
      suggested_reminder_title: hasReminder ? reminderTitle : "",
      suggested_reminder_time: hasReminder ? reminderTime : "",
      suggested_reminder_note: hasReminder ? String(result?.reminder?.note || "").trim().slice(0, 300) : "",
      source_references: [{ memory_id: memory.id, title: memory.title }],
    });

    // Recorded so the family can see what the credits were spent on, and so
    // the hourly limit above has something to count. Without this row the cap
    // could never trigger.
    await recordAiJob(base44, access, {
      job_type: "suggestion",
      status: "succeeded",
      input_summary: `Organising: ${memory.title}`,
      output_summary: `${tags.length} tags, ${people.length} people proposed`,
      source_references: [memory.title],
    });

    await audit(base44, access, {
      action: "ai.suggestion_requested",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `Suggestions were requested for: ${memory.title}`,
    });

    return shape(created);
  });

/** Applies only what was confirmed, and only to what the actor may still change. */
export const applySuggestion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ suggestion_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const suggestion = await ownedSuggestion(db, access, data.suggestion_id);
    if (suggestion.status !== "proposed") throw fail(409, "That suggestion has already been dealt with.");

    const memory = await ownedMemory(db, access, suggestion.memory_id);
    const applied = [];

    const patch = {};

    const tags = cleanTags(suggestion.suggested_tags, memory.tags);
    if (tags.length) {
      patch.tags = [...(memory.tags || []), ...tags];
      applied.push(`${tags.length} ${tags.length === 1 ? "tag" : "tags"}`);
    }

    const people = cleanNames(suggestion.suggested_people, memory.people);
    if (people.length) {
      patch.people = [...(memory.people || []), ...people];
      applied.push(`${people.length} ${people.length === 1 ? "person" : "people"}`);
    }

    const place = String(suggestion.suggested_place || "").trim();
    if (place && !memory.place) {
      patch.place = place.slice(0, 120);
      applied.push("a place");
    }

    const date = String(suggestion.suggested_date || "").trim();
    if (DATE_RE.test(date) && !memory.memory_date) {
      patch.memory_date = date;
      applied.push("a date");
    }

    if (Object.keys(patch).length) await db.Memory.update(memory.id, patch);
    if (tags.length) await ensureTags(db, access.space.id, tags);

    const reminderTitle = String(suggestion.suggested_reminder_title || "").trim();
    const reminderTime = String(suggestion.suggested_reminder_time || "").trim();
    if (reminderTitle && TIME_RE.test(reminderTime) && access.can("reminders", "create")) {
      await db.Reminder.create({
        care_space_id: access.space.id,
        title: reminderTitle,
        note: suggestion.suggested_reminder_note || "",
        time_of_day: reminderTime,
        recurrence: "daily",
        priority: "normal",
        requires_ack: true,
        active: true,
        created_by_name: access.member.full_name || "",
      });
      applied.push(`a daily reminder at ${reminderTime}`);
    }

    if (!applied.length) throw fail(403, "You do not have permission to apply anything from this suggestion.");

    const summary = applied.join(" and ");
    await db.AISuggestion.update(suggestion.id, {
      status: "applied",
      confirmed_by: context.user.id,
      confirmed_at: new Date().toISOString(),
      applied_summary: summary,
    });

    await audit(base44, access, {
      action: "ai.suggestion_applied",
      resource_type: "memory",
      resource_id: memory.id,
      summary: `A suggestion was accepted: ${summary}`,
    });

    return { ok: true, applied: summary };
  });

export const dismissSuggestion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ suggestion_id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "edit");
    const db = base44.asServiceRole.entities;
    const suggestion = await ownedSuggestion(db, access, data.suggestion_id);

    await db.AISuggestion.update(suggestion.id, {
      status: "dismissed",
      confirmed_by: context.user.id,
      confirmed_at: new Date().toISOString(),
    });

    await audit(base44, access, {
      action: "ai.suggestion_dismissed",
      resource_type: "memory",
      resource_id: suggestion.memory_id,
      summary: "A suggestion was dismissed without changing anything",
    });

    return { ok: true };
  });
