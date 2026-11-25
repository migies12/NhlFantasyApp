"use client";
import type { PublicProfile } from "@nhl/league";
import { ACCENT_COLORS } from "@nhl/league/rules";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "@/lib/client-api";
import { Avatar } from "./Avatar";
import { ImagePicker } from "./ImagePicker";
import { cardCls, FormError, inputCls, primaryBtnCls } from "./ui";

type Team = { id: number; abbrev: string; name: string };

export function ProfileEditor({ profile, nhlTeams }: { profile: PublicProfile; nhlTeams: Team[] }) {
  const router = useRouter();
  const [image, setImage] = useState(profile.imageUrl);
  const [name, setName] = useState(profile.name);
  const [tagline, setTagline] = useState(profile.tagline ?? "");
  const [fav, setFav] = useState(profile.favoriteTeam?.id ? String(profile.favoriteTeam.id) : "");
  const [accent, setAccent] = useState(profile.accentColor ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const favTeam = nhlTeams.find((t) => String(t.id) === fav);

  const save = async () => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await callApi("/api/me/profile", { method: "PUT", body: { name, tagline, favoriteTeamId: fav || null, accentColor: accent || null } });
      setMsg("Saved.");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_280px]">
      <div className={`${cardCls} space-y-4`}>
        <div className="flex items-center gap-4">
          <Avatar name={name || "?"} src={image} accent={accent || null} size={72} />
          <ImagePicker uploadUrl="/api/me/avatar" hasImage={!!image} label="photo" onChange={(u) => { setImage(u); router.refresh(); }} />
        </div>
        <label className="block text-sm">
          Display name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={inputCls} />
        </label>
        <label className="block text-sm">
          Tagline <span className="text-[var(--text-secondary)]">(your trash talk, up to 80 characters)</span>
          <input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={80} placeholder="Top shelf, where mama keeps the cookies" className={inputCls} />
        </label>
        <label className="block text-sm">
          Favorite NHL team
          <select value={fav} onChange={(e) => setFav(e.target.value)} className={inputCls}>
            <option value="">None</option>
            {nhlTeams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <fieldset>
          <legend className="mb-1 text-sm">Accent color</legend>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                aria-label={c.label}
                aria-pressed={accent === c.value}
                onClick={() => setAccent(c.value)}
                style={{ background: c.value }}
                className={`h-7 w-7 rounded-full ${accent === c.value ? "ring-2 ring-offset-2 ring-[var(--text-primary)]" : ""}`}
              />
            ))}
            <input type="color" value={accent || "#0b5cad"} onChange={(e) => setAccent(e.target.value)} aria-label="Custom color" className="h-7 w-9 cursor-pointer rounded border border-[var(--grid)] bg-transparent" />
            {accent && <button type="button" onClick={() => setAccent("")} className="text-xs underline">None</button>}
          </div>
        </fieldset>
        <div className="flex items-center gap-3">
          <button onClick={save} disabled={busy} className={primaryBtnCls}>{busy ? "Saving…" : "Save profile"}</button>
          {msg && <span className="text-sm text-[var(--text-secondary)]">{msg}</span>}
        </div>
        <FormError error={error} />
      </div>
      <div>
        <p className="mb-2 text-xs uppercase tracking-wide text-[var(--text-secondary)]">How others see you</p>
        <div className={cardCls} style={accent ? { borderTop: `4px solid ${accent}` } : undefined}>
          <div className="flex items-center gap-3">
            <Avatar name={name || "?"} src={image} accent={accent || null} size={48} />
            <div>
              <div className="font-semibold">{name || "Your name"}</div>
              {favTeam && <div className="text-xs text-[var(--text-secondary)]">{favTeam.name} fan</div>}
            </div>
          </div>
          {tagline && <p className="mt-3 text-sm italic">&ldquo;{tagline}&rdquo;</p>}
        </div>
      </div>
    </div>
  );
}
