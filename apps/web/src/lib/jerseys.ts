/**
 * Home-jersey look for each NHL club: colours and stripe patterns only (no logos or crests), used to draw
 * the jersey back on a player card. Approximate, for a personal stats app.
 *
 * base: body colour. yoke: shoulder colour (if different). stripes: bands on the sleeves and hem, outer to inner.
 * hem: "bands" (stripes across the hem), "plain" (none) or "block" (a wide band of the first stripe colour).
 * number/outline: number fill and its outline. name: nameplate lettering.
 */
export type JerseySpec = {
  base: string;
  yoke?: string;
  stripes: string[];
  hem: "bands" | "plain" | "block";
  number: string;
  outline?: string;
  name: string;
};

const W = "#ffffff", K = "#111111";

export const JERSEYS: Record<string, JerseySpec> = {
  ANA: { base: K, stripes: ["#F47A38", "#B9975B"], hem: "bands", number: "#F47A38", outline: W, name: W },
  BOS: { base: K, stripes: ["#FFB81C", W], hem: "bands", number: "#FFB81C", outline: W, name: "#FFB81C" },
  BUF: { base: "#003087", stripes: ["#FFB81C", W], hem: "bands", number: W, outline: "#FFB81C", name: W },
  CGY: { base: "#C8102E", stripes: [K, "#F1BE48", W], hem: "bands", number: W, outline: K, name: W },
  CAR: { base: "#CC0000", stripes: [K, W], hem: "bands", number: W, outline: K, name: W },
  CHI: { base: "#CF0A2C", stripes: [K, W], hem: "bands", number: K, outline: W, name: W },
  COL: { base: "#6F263D", yoke: "#236192", stripes: ["#236192", W], hem: "bands", number: W, outline: "#236192", name: W },
  CBJ: { base: "#002654", stripes: ["#CE1126", W], hem: "bands", number: W, outline: "#CE1126", name: W },
  DAL: { base: "#006847", stripes: [K, W], hem: "block", number: W, outline: K, name: W },
  DET: { base: "#CE1126", stripes: [W], hem: "block", number: W, name: W },
  EDM: { base: "#041E42", yoke: "#FF4C00", stripes: ["#FF4C00", W], hem: "bands", number: "#FF4C00", outline: W, name: W },
  FLA: { base: "#C8102E", stripes: ["#041E42", "#B9975B"], hem: "bands", number: W, outline: "#041E42", name: W },
  LAK: { base: K, stripes: [W, "#A2AAAD"], hem: "bands", number: W, outline: "#A2AAAD", name: W },
  MIN: { base: "#154734", stripes: ["#A6192E", "#DDCBA4"], hem: "bands", number: "#DDCBA4", outline: "#A6192E", name: "#DDCBA4" },
  MTL: { base: "#AF1E2D", stripes: ["#192168", W], hem: "block", number: W, outline: "#192168", name: W },
  NSH: { base: "#FFB81C", stripes: ["#041E42", W], hem: "bands", number: "#041E42", outline: W, name: "#041E42" },
  NJD: { base: "#CE1126", stripes: [K, W], hem: "bands", number: W, outline: K, name: W },
  NYI: { base: "#00539B", stripes: ["#F47D30", W], hem: "bands", number: W, outline: "#F47D30", name: W },
  NYR: { base: "#0038A8", stripes: ["#CE1126", W], hem: "bands", number: W, outline: "#CE1126", name: W },
  OTT: { base: K, stripes: ["#C52032", "#C2912C"], hem: "bands", number: W, outline: "#C52032", name: W },
  PHI: { base: "#F74902", stripes: [K, W], hem: "block", number: W, outline: K, name: W },
  PIT: { base: K, stripes: ["#FCB514"], hem: "block", number: "#FCB514", outline: W, name: "#FCB514" },
  SJS: { base: "#006D75", stripes: [K, "#EA7200", W], hem: "bands", number: W, outline: K, name: W },
  SEA: { base: "#001628", stripes: ["#99D9D9", "#E9072B"], hem: "bands", number: "#99D9D9", outline: "#001628", name: "#99D9D9" },
  STL: { base: "#002F87", stripes: ["#FCB514", "#041E42"], hem: "bands", number: "#FCB514", outline: "#041E42", name: W },
  TBL: { base: "#002868", stripes: [W], hem: "bands", number: W, name: W },
  TOR: { base: "#00205B", stripes: [W], hem: "bands", number: W, name: W },
  UTA: { base: K, stripes: ["#6CACE4", W], hem: "bands", number: W, outline: "#6CACE4", name: W },
  VAN: { base: "#00205B", stripes: ["#00843D", W], hem: "bands", number: W, outline: "#00843D", name: W },
  VGK: { base: "#333F42", stripes: ["#B4975A", K], hem: "bands", number: "#B4975A", outline: K, name: "#B4975A" },
  WSH: { base: "#C8102E", stripes: ["#041E42", W], hem: "bands", number: W, outline: "#041E42", name: W },
  WPG: { base: "#041E42", stripes: ["#004C97", "#A2AAAD", W], hem: "bands", number: W, outline: "#004C97", name: W },
};

/** A neutral jersey for players without a team. */
export const PLAIN_JERSEY: JerseySpec = { base: "#4b5d7a", stripes: [W], hem: "bands", number: W, name: W };

export const jerseyFor = (abbrev?: string | null): JerseySpec => (abbrev && JERSEYS[abbrev]) || PLAIN_JERSEY;

/** The club colour for a big jersey number on a page: the jersey body, or the number colour for black jerseys. */
export const jerseyAccent = (abbrev?: string | null) => {
  const j = jerseyFor(abbrev);
  return j.base === K || j.base === "#333F42" ? j.number : j.base;
};
