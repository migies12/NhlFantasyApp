"use client";
import { useRef, useState } from "react";
import { uploadImage } from "@/lib/resize-image";
import { FormError } from "./ui";

/** Pick → resize in the browser → upload. Calls onChange with the new URL (or null when removed). */
export function ImagePicker({ uploadUrl, hasImage, onChange, label }: { uploadUrl: string; hasImage: boolean; onChange: (url: string | null) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <div className="flex gap-2 text-sm">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="underline disabled:opacity-50">
          {busy ? "Uploading…" : hasImage ? `Change ${label}` : `Upload ${label}`}
        </button>
        {hasImage && (
          <button
            type="button"
            disabled={busy}
            className="text-[var(--text-secondary)] underline"
            onClick={async () => {
              setBusy(true);
              const res = await fetch(uploadUrl, { method: "DELETE" });
              setBusy(false);
              if (res.ok) onChange(null);
            }}
          >
            Remove
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          setError(null);
          try {
            onChange(await uploadImage(uploadUrl, file));
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      <FormError error={error} />
    </div>
  );
}
