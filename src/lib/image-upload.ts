/**
 * Prepare an admin photo for upload: shrink it, re-encode it, and drop its
 * metadata.
 *
 * Phone photos are large and carry EXIF data, often including the GPS
 * location of the nursery. Drawing the image onto a canvas and exporting
 * the canvas produces a brand-new file that contains pixels only, so no
 * camera, timestamp, or location data survives. WebP is preferred; browsers
 * that cannot encode it fall back to JPEG.
 */
export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
  type: "image/webp" | "image/jpeg";
}

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export function fitWithin(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) throw new Error("That image has no size.");
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function checkImageFile(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return "Choose a JPEG, PNG, WebP, or AVIF image.";
  if (file.size > MAX_SOURCE_BYTES) return "That image is over 25 MB. Choose a smaller one.";
  return null;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareImage(
  file: File,
  { maxEdge = 1600, quality = 0.82 }: { maxEdge?: number; quality?: number } = {},
): Promise<PreparedImage> {
  const problem = checkImageFile(file);
  if (problem) throw new Error(problem);
  // imageOrientation applies the EXIF rotation before the metadata is dropped,
  // so portrait phone photos are not saved sideways.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const size = fitWithin(bitmap.width, bitmap.height, maxEdge);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot resize images.");
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const webp = await canvasToBlob(canvas, "image/webp", quality);
    // Some browsers silently return PNG when they cannot encode WebP.
    if (webp && webp.type === "image/webp") return { blob: webp, ...size, type: "image/webp" };
    const jpeg = await canvasToBlob(canvas, "image/jpeg", quality);
    if (!jpeg) throw new Error("Could not process that image.");
    return { blob: jpeg, ...size, type: "image/jpeg" };
  } finally {
    bitmap.close();
  }
}
