/** Re-encode photographs before upload so metadata, including GPS, is removed. */
export async function compressImage(file, { maxEdge = 1800, quality = 0.82 } = {}) {
  const unsupported = () => {
    const error = new Error("This photo could not be prepared safely. Please choose a JPEG or PNG photo; animated GIFs are not supported.");
    error.code = "IMAGE_PREPARATION_FAILED";
    return error;
  };
  if (!file?.type?.startsWith("image/") || file.type === "image/gif") throw unsupported();

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw unsupported();
  }
  if (!bitmap?.width || !bitmap?.height) {
    bitmap?.close?.();
    throw unsupported();
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw unsupported();
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw unsupported();
    const name = (file.name || "photo").replace(/\.[^.]+$/, "");
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } finally {
    bitmap.close?.();
  }
}
