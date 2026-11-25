"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { callApi } from "@/lib/client-api";
import { TeamLogo } from "../Avatar";
import { ImagePicker } from "../ImagePicker";
import { btnCls, FormError, inputCls, primaryBtnCls } from "../ui";

type Team = { id: string; name: string; abbrev: string | null; motto: string | null; logoUrl: string | null };

export function TeamBrandingEditor({ leagueId, team, accent }: { leagueId: string; team: Team; accent?: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(team.name);
  const [abbrev, setAbbrev] = useState(team.abbrev ?? "");
  const [motto, setMotto] = useState(team.motto ?? "");
  const [logo, setLogo] = useState(team.logoUrl);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)} className={btnCls}>Customize team</button>;
  return (
    <div className="w-full space-y-3 rounded-xl border border-[var(--grid)] p-3">
      <div className="flex items-center gap-3">
        <TeamLogo name={name} abbrev={abbrev || null} src={logo} accent={accent} size={56} />
        <ImagePicker uploadUrl={`/api/leagues/${leagueId}/teams/${team.id}/logo`} hasImage={!!logo} label="logo" onChange={(u) => { setLogo(u); router.refresh(); }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <label className="text-sm">Team name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputCls} /></label>
        <label className="text-sm">Abbreviation<input value={abbrev} onChange={(e) => setAbbrev(e.target.value.toUpperCase())} maxLength={4} placeholder="MUK" className={inputCls} /></label>
      </div>
      <label className="block text-sm">Motto<input value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={80} placeholder="Bar down or bust" className={inputCls} /></label>
      <div className="flex gap-2">
        <button
          disabled={busy}
          className={primaryBtnCls}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await callApi(`/api/leagues/${leagueId}/teams/${team.id}`, { method: "PUT", body: { name, abbrev, motto } });
              setOpen(false);
              router.refresh();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </button>
        <button onClick={() => setOpen(false)} className={btnCls}>Close</button>
      </div>
      <FormError error={error} />
    </div>
  );
}
