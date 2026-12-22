import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { audit, fail, requireActiveMember, requireMember, signFile } from "@/lib/server/access.server";
import { buildConsultationReport, buildExport } from "@/lib/server/export-build.server";

/**
 * Exporting is a permission of its own (`export`), never implied by being able
 * to view memories. Every read below is scoped to the caller's own care space,
 * and the finished archive is stored privately and can be opened only by the
 * person who asked for it.
 */

const STALL_MS = 5 * 60 * 1000;

const shape = (record) => ({
  id: record.id,
  status: record.status || "preparing",
  file_name: record.file_name || "",
  byte_size: record.byte_size || 0,
  memory_count: record.memory_count || 0,
  media_count: record.media_count || 0,
  media_skipped: record.media_skipped || 0,
  warnings: record.warnings || "",
  error: record.error || "",
  started_at: record.started_at || record.created_date || "",
  completed_at: record.completed_at || "",
  downloaded_at: record.downloaded_at || "",
  // A "preparing" record older than a quarter of an hour did not finish: the
  // person is told that plainly instead of watching a spinner forever.
  stalled:
    record.status === "preparing" &&
    Date.now() - new Date(record.started_at || record.created_date || 0).getTime() > STALL_MS,
});

export const requestExport = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "export", "create");
    const db = base44.asServiceRole.entities;

    const open = await db.ExportRequest.filter(
      {
        care_space_id: access.space.id,
        status: "preparing",
      },
      { limit: 5 },
    );
    const active = (open.items || []).filter(
      (record) => Date.now() - new Date(record.started_at || record.created_date || 0).getTime() < STALL_MS,
    );
    if (active.length) throw fail(400, "An export is already being prepared. Give it a moment.");

    const startedAt = new Date().toISOString();
    const record = await db.ExportRequest.create({
      care_space_id: access.space.id,
      requested_by_user_id: context.user.id,
      requested_by_name: access.member.full_name || "",
      requested_by_email: access.member.email || "",
      status: "preparing",
      started_at: startedAt,
      download_count: 0,
    });

    // The request itself is part of the history, before anything is built.
    await audit(base44, access, {
      action: "export.requested",
      resource_type: "export_request",
      resource_id: record.id,
      summary: "An export was requested",
    });

    try {
      const result = await buildExport(base44, access);
      const file = new File([result.bytes], result.fileName, { type: "application/zip" });
      const uploaded = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
      if (!uploaded?.file_uri) throw new Error("The archive could not be stored.");

      await db.ExportRequest.update(record.id, {
        status: "ready",
        file_uri: uploaded.file_uri,
        file_name: result.fileName,
        byte_size: result.bytes.length,
        memory_count: result.counts.memories,
        media_count: result.mediaFiles,
        media_bytes: result.mediaBytes,
        media_skipped: result.mediaSkipped,
        warnings: result.warnings
          .map((warning) => `${warning.memory ? `${warning.memory}: ` : ""}${warning.name} — ${warning.reason}`)
          .join("\n")
          .slice(0, 4000),
        completed_at: new Date().toISOString(),
      });

      // The audit record counts the export; it never copies what is inside it.
      await audit(base44, access, {
        action: "export.completed",
        resource_type: "export_request",
        resource_id: record.id,
        summary: `Export prepared: ${result.counts.memories} memories, ${result.mediaFiles} media files`,
      });

      return {
        id: record.id,
        status: "ready",
        counts: result.counts,
        media_skipped: result.mediaSkipped,
      };
    } catch (error) {
      // A failure is shown to the person who asked, and leaves no half-usable
      // archive behind: the record is marked failed and holds no file.
      const message = String(error?.message || "The export could not be prepared.").slice(0, 300);
      await db.ExportRequest
        .update(record.id, { status: "failed", error: message, completed_at: new Date().toISOString() })
        .catch(() => {});
      await audit(base44, access, {
        action: "export.failed",
        resource_type: "export_request",
        resource_id: record.id,
        summary: "An export could not be prepared",
      }).catch(() => {});
      return { id: record.id, status: "failed", error: message };
    }
  });

export const listExports = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("export", "create")) return { can_export: false, items: [] };

    const page = await base44.asServiceRole.entities.ExportRequest.filter(
      { care_space_id: access.space.id, requested_by_user_id: context.user.id },
      { sort: "-created_date", limit: 10 },
    );
    return { can_export: true, items: (page.items || []).map(shape) };
  });

export const getExportDownload = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    if (!access.can("export", "create")) throw fail(403, "You do not have permission to download an export.");

    const db = base44.asServiceRole.entities;
    const record = await db.ExportRequest.get(data.id).catch(() => null);
    // Three conditions, all required: the same care space, the same person, and
    // a finished archive. Anyone else gets nothing at all.
    if (
      !record ||
      record.care_space_id !== access.space.id ||
      record.requested_by_user_id !== context.user.id
    ) {
      throw fail(404, "That export could not be found.");
    }
    if (record.status !== "ready" || !record.file_uri) {
      throw fail(400, "That export is not ready to download.");
    }

    const url = await signFile(base44, record.file_uri, 300).catch(() => null);
    if (!url) throw fail(400, "That export can no longer be opened. Please prepare a new one.");

    await db.ExportRequest.update(record.id, {
      downloaded_at: new Date().toISOString(),
      download_count: (record.download_count || 0) + 1,
    });
    await audit(base44, access, {
      action: "export.downloaded",
      resource_type: "export_request",
      resource_id: record.id,
      summary: "An export was downloaded",
    });

    // Short-lived by design: the archive stays private, and each download asks
    // for a fresh link rather than leaving a permanent public address.
    return { url };
  });

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * C6. Carries the family's full export permission (`export`, `create`) and,
 * on top of it, excludes the patient role: the report is built in part from
 * `CareObservation`, which is caregiver-only content, so generating it must
 * be too.
 */
export const getConsultationReport = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      from: dateField,
      to: dateField,
      questions: z.array(z.string().max(300)).max(20).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireMember(base44, context.user, "export", "create");
    if (access.role === "patient") {
      throw fail(403, "This report is prepared by caregivers for an appointment, not by the person it is about.");
    }
    if (data.to < data.from) throw fail(400, "The end of the date range must not be before its start.");

    const result = await buildConsultationReport(base44, access, {
      from: data.from,
      to: data.to,
      questions: (data.questions || []).map((question) => question.trim()).filter(Boolean),
    });

    await audit(base44, access, {
      action: "consultation_report.generated",
      resource_type: "consultation_report",
      resource_id: `${data.from}:${data.to}`,
      summary: "A consultation report was prepared",
    });

    return result;
  });
