"use client";

import { injuryLabel, injurySummary } from "@nhl/league/rules";
import { createContext, useContext } from "react";

/** The fields a tag needs (InjuryBrief from @nhl/db, kept local so this file stays browser-safe). */
export interface InjuryInfo {
  status: string;
  injury: string | null;
  returnDate: string | null;
}

const InjuryContext = createContext<Record<number, InjuryInfo>>({});

/** Holds the current injury report for every tag on the page (filled by InjuryData in app/template.tsx). */
export function InjuryProvider({ injuries, children }: { injuries: Record<number, InjuryInfo>; children: React.ReactNode }) {
  return <InjuryContext.Provider value={injuries}>{children}</InjuryContext.Provider>;
}

/** The player's report, or undefined when he's healthy. */
export function useInjury(playerId: number | null | undefined) {
  const all = useContext(InjuryContext);
  return playerId == null ? undefined : all[playerId];
}

/** All reports, for filters and lineup warnings. */
export function useInjuries() {
  return useContext(InjuryContext);
}

/**
 * Injury tag beside a player's name (docs/DESIGN.md tags): IR, OUT and SUSP on a red wash, DTD on gold.
 * Renders nothing for healthy players, so it can sit in every player row. `long` spells the status out.
 */
export function InjuryTag({ playerId, long = false, className = "" }: { playerId: number; long?: boolean; className?: string }) {
  const i = useInjury(playerId);
  if (!i) return null;
  const l = injuryLabel(i.status);
  const summary = injurySummary(i);
  return (
    <span className={`tag ${l.tone === "dtd" ? "tag-dtd" : "tag-out"} ml-2 align-[2px] font-sans ${className}`} title={summary}>
      <span aria-hidden>{long ? l.text : l.tag}</span>
      <span className="sr-only">{summary}</span>
    </span>
  );
}
