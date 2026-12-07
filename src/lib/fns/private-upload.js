import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { fail, requireActiveMember } from "@/lib/server/access.server";

/** Upload through an authenticated server operation and bind the resulting URI to its uploader. */
export const uploadPrivateOwnedFile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator((data) => {
    if (!(data instanceof FormData)) throw new Error("A file is required.");
    const file = data.get("file");
    const purpose = data.get("purpose");
    if (!(file instanceof File) || !file.size || file.size > 15 * 1024 * 1024) throw new Error("Choose a file smaller than 15 MB.");
    if (!/^(image|audio)\//.test(file.type) || !["memory", "story", "member"].includes(purpose)) throw new Error("This file type is not supported.");
    return data;
  })
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const access = await requireActiveMember(base44, context.user);
    const purpose = data.get("purpose");
    const permitted = purpose === "member" ? access.role === "owner" : purpose === "story" ? access.can("stories", "create") : access.can("memories", "create") || access.can("memories", "edit");
    if (!permitted) throw fail(403, "You cannot upload files here.");
    const { file_uri } = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file: data.get("file") });
    if (!file_uri || file_uri.length > 800) throw fail(503, "That file could not be uploaded.");
    await base44.asServiceRole.entities.PrivateUpload.create({ care_space_id: access.space.id, user_id: context.user.id, purpose, file_uri });
    return { file_uri };
  });

export function uploadOwnedFile(file, purpose, { signal } = {}) {
  const form = new FormData();
  form.set("file", file);
  form.set("purpose", purpose);
  return uploadPrivateOwnedFile({ data: form, signal });
}
