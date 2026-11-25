import { removeAvatar, setAvatar } from "@nhl/league";
import { api, imageBody } from "@/lib/api";
import { requireDb } from "@/lib/leagues";

/** Body: the image itself, already resized by the client. */
export async function POST(req: Request) {
  const { contentType, bytes } = await imageBody(req);
  return api(req, async (userId) => ({ imageUrl: await setAvatar(requireDb(), userId, contentType, bytes) }));
}

export async function DELETE(req: Request) {
  return api(req, async (userId) => {
    await removeAvatar(requireDb(), userId);
  });
}
