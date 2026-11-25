export const pct = (f: number, a: number) => (f + a === 0 ? null : (100 * f) / (f + a));
export const fmtPct = (v: number | null) => (v == null ? "–" : `${v.toFixed(1)}`);
export const per60 = (n: number, seconds: number) => (seconds > 0 ? (n * 3600) / seconds : null);
export const fmt = (v: number | null, d = 2) => (v == null ? "–" : v.toFixed(d));
export const toi = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
};
