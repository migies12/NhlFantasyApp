import type { Situation, Strength } from "./types";

/**
 * NHL situationCode: 4 digits = away goalie (1/0), away skaters, home skaters, home goalie (1/0).
 * "1551" = 5v5 with both goalies in.
 */
export function parseSituationCode(code: string | null | undefined): Situation | null {
  if (!code || !/^\d{4}$/.test(code)) return null;
  return {
    awayGoalie: code[0] === "1",
    awaySkaters: Number(code[1]),
    homeSkaters: Number(code[2]),
    homeGoalie: code[3] === "1",
  };
}

/** Strength from one team's point of view. */
export function strengthFor(s: Situation, isHome: boolean): Strength {
  const own = isHome ? s.homeSkaters : s.awaySkaters;
  const opp = isHome ? s.awaySkaters : s.homeSkaters;
  const ownGoalie = isHome ? s.homeGoalie : s.awayGoalie;
  const oppGoalie = isHome ? s.awayGoalie : s.homeGoalie;
  if (!oppGoalie) return "EN-for";
  if (!ownGoalie) return "EN-against";
  if (own === opp) {
    if (own === 5) return "5v5";
    if (own === 4) return "4v4";
    if (own === 3) return "3v3";
    return "other";
  }
  return own > opp ? "PP" : "SH";
}
