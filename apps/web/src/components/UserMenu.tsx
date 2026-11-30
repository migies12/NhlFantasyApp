"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await authClient.signOut();
        router.push("/sign-in");
        router.refresh();
      }}
      className="font-semibold text-[var(--ink-2)] hover:text-[var(--ink)]"
    >
      Sign out
    </button>
  );
}
