"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { FormError, inputCls, primaryBtnCls } from "./ui";

export function AuthForm({ mode, next }: { mode: "sign-in" | "sign-up"; next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const password = String(f.get("password"));
    setPending(true);
    setError(null);
    const res =
      mode === "sign-up"
        ? await authClient.signUp.email({ name: String(f.get("name")).trim(), email, password })
        : await authClient.signIn.email({ email, password });
    setPending(false);
    if (res.error) {
      setError(res.error.message ?? "Something went wrong. Try again.");
      return;
    }
    router.push(next);
    router.refresh();
  }

  const other = mode === "sign-in" ? "sign-up" : "sign-in";
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {mode === "sign-up" && (
        <label className="block text-sm">
          Your name
          <input name="name" required maxLength={60} autoComplete="name" className={inputCls} />
        </label>
      )}
      <label className="block text-sm">
        Email
        <input name="email" type="email" required autoComplete="email" className={inputCls} />
      </label>
      <label className="block text-sm">
        Password
        <input name="password" type="password" required minLength={8} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} className={inputCls} />
      </label>
      <FormError error={error} />
      <button disabled={pending} className={`${primaryBtnCls} w-full`}>
        {pending ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
      <p className="text-center text-sm text-[var(--text-secondary)]">
        {mode === "sign-in" ? "New here? " : "Already have an account? "}
        <Link href={`/sign-in?mode=${other}&next=${encodeURIComponent(next)}`} className="underline">
          {mode === "sign-in" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
