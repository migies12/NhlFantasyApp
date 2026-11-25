"use client";
import { usePathname } from "next/navigation";
import { useRef } from "react";

/** Picking a name signs in as that fake manager straight away and stays on the same page. */
export function SandboxSwitch({ action, accounts, current }: { action: (f: FormData) => Promise<void>; accounts: { id: string; name: string }[]; current: string }) {
  const form = useRef<HTMLFormElement>(null);
  const path = usePathname();
  return (
    <form ref={form} action={action}>
      <input type="hidden" name="next" value={path} />
      <select
        name="userId"
        defaultValue={current}
        key={current}
        onChange={() => form.current?.requestSubmit()}
        aria-label="Act as"
        className="rounded-[10px] border border-[var(--grid)] bg-[var(--surface-2)] px-2 py-1 text-sm font-semibold"
      >
        {!current && <option value="">Signed out (pick someone)</option>}
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
      </select>
    </form>
  );
}
