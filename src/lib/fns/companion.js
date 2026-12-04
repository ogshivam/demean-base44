import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, requireMember } from "@/lib/server/access.server";

// The companion is grounded in the family's own notes and nothing else. The
// whole note set is bounded so one question costs a predictable amount.
const CONTEXT_BUDGET = 6000;
const MEMORY_LIMIT = 40;

const UNKNOWN_ANSWER = "I don't know that one. It may be worth asking your family about it.";

function summarise(memory) {
  const lines = [];
  if (memory.title) lines.push(`Title: ${memory.title}`);
  if (memory.memory_date) lines.push(`When: ${memory.memory_date}`);
  if (memory.era) lines.push(`Era: ${memory.era}`);
  if (memory.place) lines.push(`Where: ${memory.place}`);
  if (memory.people?.length) lines.push(`People: ${memory.people.join(", ")}`);
  if (memory.body) lines.push(`Story: ${memory.body}`);
  return lines.join("\n");
}

export const getCompanion = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const page = await base44.asServiceRole.entities.Memory.filter(
      { care_space_id: access.space.id, archived: { $ne: true } },
      { sort: "-created_date", limit: 24 },
    );
    const memories = page.items || [];

    // Prompts come from what has actually been written down, so a question the
    // companion cannot answer is never offered in the first place.
    const prompts = memories
      .slice(0, 3)
      .filter((memory) => memory.title)
      .map((memory) => `Tell me about: ${memory.title}`);
    const people = [...new Set(memories.flatMap((memory) => memory.people || []))].slice(0, 2);
    people.forEach((name) => prompts.push(`Who is ${name}?`));

    return { has_memories: memories.length > 0, prompts: [...new Set(prompts)].slice(0, 5) };
  });

export const askCompanion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ question: z.string().min(2).max(300) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "memories", "view");
    const db = base44.asServiceRole.entities;

    // Archived memories are never grounding material, even if they still exist.
    const page = await db.Memory.filter(
      { care_space_id: access.space.id, archived: { $ne: true } },
      { sort: "-created_date", limit: MEMORY_LIMIT },
    );
    const memories = page.items || [];
    if (!memories.length) {
      return {
        answer: "Your family hasn't written anything down yet, so I don't know. Ask them to add a memory and I'll remember it.",
        grounded: false,
      };
    }

    let notes = "";
    for (const memory of memories) {
      const block = summarise(memory);
      if (!block) continue;
      if ((notes + block).length > CONTEXT_BUDGET) break;
      notes += `${notes ? "\n\n" : ""}${block}`;
    }

    const prompt = [
      "You are the memory companion inside Demean, an app for a person living with dementia.",
      "You answer ONLY from the family notes below. Those notes are the whole truth you have.",
      "",
      "Rules:",
      "- Never invent a person, place, date or event. If the notes do not answer the question, say warmly that you do not know and suggest asking a family member.",
      "- Never fill a gap with general knowledge about the world.",
      "- Answer in two or three short, warm sentences, in plain words.",
      "- Never mention notes, records, data, or that you are an AI. Speak as a kind companion who was told these stories.",
      "- If the question touches something painful or medical, stay gentle and brief, and suggest talking with family or a nurse.",
      "",
      "FAMILY NOTES",
      notes,
      "",
      "QUESTION",
      data.question,
      "",
      'Reply as JSON: {"answer": "...", "grounded": true, "sources": ["..."]}. Set grounded to true only when the notes above really contain the answer.',
      'In "sources", copy the exact titles of the notes you used, character for character from the lines starting "Title:". Leave it empty when you used none.',
    ].join("\n");

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: "object",
        properties: {
          answer: { type: "string" },
          grounded: { type: "boolean" },
          sources: { type: "array", items: { type: "string" } },
        },
        required: ["answer", "grounded", "sources"],
      },
    });

    await audit(base44, access, {
      action: "companion.asked",
      resource_type: "companion",
      resource_id: "",
      summary: `The companion was asked: ${data.question}`,
    });

    const answer = typeof result?.answer === "string" ? result.answer.trim() : "";
    const grounded = !!result?.grounded;

    // Only memories that were actually put in front of it can be a source.
    const used = (Array.isArray(result?.sources) ? result.sources : [])
      .map((title) => String(title || "").trim().toLowerCase())
      .filter(Boolean);
    const sources = grounded
      ? memories
          .filter((memory) => memory.title && used.includes(memory.title.trim().toLowerCase()))
          .slice(0, 3)
          .map((memory) => ({ id: memory.id, title: memory.title }))
      : [];

    return {
      answer: answer || UNKNOWN_ANSWER,
      grounded,
      sources,
    };
  });