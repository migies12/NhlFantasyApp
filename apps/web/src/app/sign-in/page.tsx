import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getUser, safeNext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getUser()) redirect(next);
  const mode = sp.mode === "sign-up" ? "sign-up" : "sign-in";
  return (
    <div className="mx-auto max-w-sm pt-6">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">{mode === "sign-in" ? "Sign in" : "Create your account"}</h1>
      <p className="mb-5 text-sm text-[var(--text-secondary)]">
        {mode === "sign-in" ? "Welcome back." : "You need an account to create or join a league."}
      </p>
      <AuthForm mode={mode} next={next} />
    </div>
  );
}
