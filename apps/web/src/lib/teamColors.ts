/** Primary colours of the 32 NHL clubs, shown only as thin stripes (jersey chip bar, card rules). */
export const TEAM_COLORS: Record<string, string> = {
  ANA: "#F47A38", BOS: "#FFB81C", BUF: "#003087", CGY: "#C8102E", CAR: "#CC0000", CHI: "#CF0A2C",
  COL: "#6F263D", CBJ: "#002654", DAL: "#006847", DET: "#CE1126", EDM: "#FF4C00", FLA: "#C8102E",
  LAK: "#111111", MIN: "#154734", MTL: "#AF1E2D", NSH: "#FFB81C", NJD: "#CE1126", NYI: "#00539B",
  NYR: "#0038A8", OTT: "#C52032", PHI: "#F74902", PIT: "#FCB514", SJS: "#006D75", SEA: "#99D9D9",
  STL: "#002F87", TBL: "#002868", TOR: "#00205B", UTA: "#6CACE4", VAN: "#00205B", VGK: "#B4975A",
  WSH: "#C8102E", WPG: "#041E42",
};

export const teamColor = (abbrev?: string | null) => (abbrev && TEAM_COLORS[abbrev]) || "var(--ink-3)";
