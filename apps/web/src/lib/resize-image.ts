/**
 * Center-crops a picked file to a square and resizes it in the browser, so uploads stay ~10-40 KB.
 * Returns WebP where supported, else JPEG.
 */
export async function resizeToSquare(file: File, size = 256): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 15_000_000) throw new Error("That image is over 15 MB. Choose a smaller one.");
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.85));
  const webp = await toBlob("image/webp");
  const blob = webp && webp.type === "image/webp" ? webp : await toBlob("image/jpeg");
  if (!blob) throw new Error("Couldn't process that image.");
  return blob;
}

export async function uploadImage(url: string, file: File): Promise<string> {
  const blob = await resizeToSquare(file);
  const res = await fetch(url, { method: "POST", headers: { "content-type": blob.type }, body: blob });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Upload failed.");
  return (json.imageUrl ?? json.logoUrl) as string;
}
