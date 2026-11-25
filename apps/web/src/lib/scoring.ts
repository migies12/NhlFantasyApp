"use client";
import { PRESETS, type ScoringRules } from "@nhl/stats";
import { useEffect, useState } from "react";

const KEY = "rinklab.scoring";

/** Custom scoring rules, kept in the browser until accounts exist (milestone 2). */
export function useScoringRules(): [ScoringRules, (r: ScoringRules) => void] {
  const [rules, setRules] = useState<ScoringRules>(PRESETS.points!.rules);
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved) setRules(JSON.parse(saved));
  }, []);
  const save = (r: ScoringRules) => {
    setRules(r);
    localStorage.setItem(KEY, JSON.stringify(r));
  };
  return [rules, save];
}
