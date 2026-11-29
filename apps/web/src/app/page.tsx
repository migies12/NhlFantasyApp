import { redirect } from "next/navigation";

/**
 * The site starts at My Teams (sign-in first when signed out). The stats explorer that used to live here
 * is at /players, so old links with filters (/?view=goalies…) carry over.
 */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") p.set(k, v);
  const qs = p.toString();
  redirect(qs ? `/players?${qs}` : "/leagues");
}
