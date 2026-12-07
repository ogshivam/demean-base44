/**
 * Photographs are compressed in the browser before upload: a 4MB phone photo
 * becomes a few hundred kilobytes, which keeps uploads quick and storage small
 * without visibly changing the picture.
 */
export async function compressImage(file, { maxEdge = 1800, quality = 0.82 } = {}) {
  if (!file || !file.type?.startsWith("image/") || file.type === "image/gif") {
    throw new Error("Choose a photograph in a supported format, such as JPEG or PNG.");
  }

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This photograph could not be opened. Please try a JPEG or PNG.");

  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) { bitmap.close?.(); throw new Error("This photograph could not be prepared safely."); }
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("This photograph could not be prepared safely.");

  const name = (file.name || "photo").replace(/\.[^.]+$/, "");
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
}
