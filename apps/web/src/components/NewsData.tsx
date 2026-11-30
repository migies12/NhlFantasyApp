import { latestNewsByPlayer, newsSeenByUser } from "@nhl/db";
import { NewsProvider } from "@/components/PlayerNews";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/session";

/** Loads who has recent news and what the signed-in user has read, once per page, for every NewsButton below. */
export async function NewsData({ children }: { children: React.ReactNode }) {
  const db = getDb();
  const user = db ? await getUser().catch(() => null) : null;
  const [latest, seen] = db && user ? await Promise.all([latestNewsByPlayer(db).catch(() => ({})), newsSeenByUser(db, user.id).catch(() => ({}))]) : [{}, {}];
  return (
    <NewsProvider latest={latest} seen={seen} signedIn={!!user}>
      {children}
    </NewsProvider>
  );
}
