"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** What the server knows about games on now (from `liveStatus` in @nhl/league). */
export type LiveInfo = { live: number; nextStart: string | null; updatedAt: string | null };

const STALE_MS = 5 * 60_000;
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";

/**
 * Keeps a page's scores current: re-renders its server data every 30 seconds while NHL games are on,
 * a minute after the next puck drop otherwise, and every 5 minutes as a fallback. Only while the tab is visible.
 */
export function LiveRefresh({ info }: { info: LiveInfo | null }) {
  const router = useRouter();
  const live = !!info?.live;
  const nextStart = info?.nextStart ?? null;
  useEffect(() => {
    const untilStart = nextStart ? Date.parse(nextStart) + 60_000 - Date.now() : Infinity;
    const every = live ? 30_000 : Math.max(30_000, Math.min(5 * 60_000, untilStart));
    let last = Date.now();
    const refresh = () => {
      last = Date.now();
      router.refresh();
    };
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), every);
    const onShow = () => document.visibilityState === "visible" && Date.now() - last > every && refresh();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [router, live, nextStart]);
  return null;
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  return `${m} min ago`;
}

/**
 * One line on how live the scores are: "Live, updated just now", "Live, scores last updated 7:42 PM ET"
 * when updates have stopped, or "Next games 7:00 PM ET". Nothing when no games are on today.
 */
export function LiveNote({ info, className = "" }: { info: LiveInfo | null; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  if (!info) return null;
  if (info.live > 0) {
    const age = info.updatedAt && now ? now - Date.parse(info.updatedAt) : null;
    const stale = !info.updatedAt || (age != null && age > STALE_MS);
    return (
      <span className={`live-pill !text-sm !font-normal ${className}`} title="Fantasy points update about once a minute while NHL games are on">
        <span className="live-dot" />
        <span><b className="font-semibold">Live</b>{stale ? (info.updatedAt ? `, scores last updated ${time(info.updatedAt)}` : ", scores update after the next data refresh") : age != null ? `, updated ${ago(age)}` : ""}</span>
      </span>
    );
  }
  if (info.nextStart) return <span className={className}>Next games {time(info.nextStart)}</span>;
  return null;
}

/** A number that briefly highlights when it changes between refreshes (a goal, an assist, a save). */
export function TickNumber({ value, digits = 1, className = "", empty = "–" }: { value: number | null; digits?: number; className?: string; empty?: string }) {
  const prev = useRef(value);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (prev.current != null && value != null && value !== prev.current) setTick((n) => n + 1);
    prev.current = value;
  }, [value]);
  return (
    <span key={tick} className={`${className}${tick ? " ticked" : ""}`}>
      {value == null ? empty : value.toFixed(digits)}
    </span>
  );
}
