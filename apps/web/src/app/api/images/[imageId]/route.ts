import { getImage } from "@nhl/league";
import { requireDb } from "@/lib/leagues";

/** Uploaded avatars and team logos. Ids are random and never reused, so responses cache forever. */
export async function GET(_: Request, { params }: { params: Promise<{ imageId: string }> }) {
  const { imageId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(imageId)) return new Response("Not found", { status: 404 });
  const img = await getImage(requireDb(), imageId);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.bytes), {
    headers: { "content-type": img.contentType, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
