import { currentInjuries } from "@nhl/db";
import { InjuryProvider } from "@/components/Injury";
import { getDb } from "@/lib/db";

/** Loads the injury report once per page so every InjuryTag below can read it. */
export async function InjuryData({ children }: { children: React.ReactNode }) {
  const db = getDb();
  const injuries = db ? await currentInjuries(db).catch(() => ({})) : {};
  return <InjuryProvider injuries={injuries}>{children}</InjuryProvider>;
}
