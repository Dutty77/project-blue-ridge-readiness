import { PHOTO_MAX_BYTES } from "@/lib/photo-size";

/**
 * Shrinks a photo to a JPEG under the upload limit.
 * Receipts use a larger edge and grayscale so small print stays readable inside the same limit.
 */
export async function compressPhoto(file: File, opts: { edge?: number; gray?: boolean } = {}): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  let edge = opts.edge ?? 1280;
  let quality = opts.gray ? 0.78 : 0.72;
  let last: Blob | null = null;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) break;
    if (opts.gray) context.filter = "grayscale(1) contrast(1.15)";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) break;
    last = blob;
    if (blob.size <= PHOTO_MAX_BYTES) return blob;
    quality = Math.max(0.45, quality - 0.08);
    edge = Math.round(edge * 0.82);
  }
  if (last && last.size <= PHOTO_MAX_BYTES) return last;
  throw new Error("That photo is still over 300 KB after compressing. Try a smaller one.");
}
