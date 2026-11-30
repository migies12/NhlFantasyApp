"use client";

import { hasUnseenNews, newsAge } from "@nhl/league/rules";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnchoredPopup } from "@/components/Popup";
import { callApi } from "@/lib/client-api";

type NewsState = {
  /** Newest news time per player (epoch ms), last 30 days. */
  latest: Record<number, number>;
  /** When the signed-in user last opened each player's news (epoch ms). */
  seen: Record<number, number>;
  signedIn: boolean;
  markSeen: (playerId: number, at: number) => void;
};

const NewsContext = createContext<NewsState>({ latest: {}, seen: {}, signedIn: false, markSeen: () => {} });

/** Holds who has news and what this user has read, for every news icon on the page (filled in app/template.tsx). */
export function NewsProvider({ latest, seen: initialSeen, signedIn, children }: { latest: Record<number, number>; seen: Record<number, number>; signedIn: boolean; children: React.ReactNode }) {
  const [seen, setSeen] = useState(initialSeen);
  // A navigation brings fresh data from the server: take it, keeping anything opened since.
  useEffect(() => setSeen((s) => ({ ...initialSeen, ...Object.fromEntries(Object.entries(s).filter(([k, v]) => v > (initialSeen[Number(k)] ?? 0))) })), [initialSeen]);
  const markSeen = useCallback((playerId: number, at: number) => setSeen((s) => ({ ...s, [playerId]: at })), []);
  const value = useMemo(() => ({ latest, seen, signedIn, markSeen }), [latest, seen, signedIn, markSeen]);
  return <NewsContext.Provider value={value}>{children}</NewsContext.Provider>;
}

type Item = { id: string; headline: string; story: string | null; publishedAt: number; source: string };

/**
 * News icon beside a player's name. Renders nothing when he has no news in the last 30 days, so it can sit in
 * every player row next to the injury tag. A red dot means news the signed-in user hasn't opened yet; opening
 * the popup clears it (saved per user on the server).
 */
export function NewsButton({ playerId, name, className = "" }: { playerId: number; name: string; className?: string }) {
  const { latest, seen, signedIn, markSeen } = useContext(NewsContext);
  const [open, setOpen] = useState(false);
  // "New" marks in the popup compare with what the user had seen before this open.
  const [seenBefore, setSeenBefore] = useState<number | undefined>(undefined);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btn.current?.focus();
  }, []);
  const at = latest[playerId];
  if (at == null || !signedIn) return null;
  const unseen = hasUnseenNews(at, seen[playerId], Date.now());
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`news-btn ${className}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`News about ${name}${unseen ? " (new)" : ""}`}
        title={unseen ? "New player news" : "Player news"}
        onClick={(e) => {
          // Rows can be links or labels: the icon only opens the news.
          e.preventDefault();
          e.stopPropagation();
          if (open) return close(true);
          setSeenBefore(seen[playerId]);
          setOpen(true);
        }}
      >
        <NewsIcon />
        {unseen && <span className="dot" aria-hidden />}
      </button>
      {open && <NewsPopup anchor={btn.current} playerId={playerId} name={name} seenBefore={seenBefore} onSeen={(t) => markSeen(playerId, t)} onClose={close} />}
    </>
  );
}

function NewsPopup({ anchor, playerId, name, seenBefore, onSeen, onClose }: { anchor: HTMLElement | null; playerId: number; name: string; seenBefore?: number; onSeen: (at: number) => void; onClose: (returnFocus: boolean) => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    callApi<{ items: Item[] }>(`/api/players/${playerId}/news`)
      .then(async (d) => {
        if (!alive) return;
        setItems(d.items);
        const r = await callApi<{ seenAt: number }>(`/api/players/${playerId}/news/seen`, { method: "POST" }).catch(() => null);
        if (r) onSeen(r.seenAt);
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
    // onSeen changes every render; the fetch should run once per open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId]);
  const now = Date.now();
  return (
    <AnchoredPopup anchor={anchor} title={name} context="Player news" label={`News about ${name}`} width={360} align="start" className="news-pop" onClose={onClose}>
      {error ? (
        <p className="none" role="alert">{error}</p>
      ) : !items ? (
        <p className="none">Loading…</p>
      ) : items.length === 0 ? (
        <p className="none">No news in the last 30 days.</p>
      ) : (
        <div className="list">
          {items.map((i) => {
            const fresh = (seenBefore == null || i.publishedAt > seenBefore) && hasUnseenNews(i.publishedAt, seenBefore, now);
            return (
              <article key={i.id}>
                <time dateTime={new Date(i.publishedAt).toISOString()} title={new Date(i.publishedAt).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }) + " ET"} className={fresh ? "new" : undefined}>
                  {newsAge(i.publishedAt, now)}
                </time>
                <h3>{i.headline}</h3>
                {i.story && <p className="story">{i.story}</p>}
              </article>
            );
          })}
        </div>
      )}
      <p className="note">News from RotoWire, via ESPN.</p>
    </AnchoredPopup>
  );
}

/** A folded newspaper, drawn in the current text colour (no icon set; docs/DESIGN.md). */
function NewsIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M4 4.5h10v11H5.5A1.5 1.5 0 0 1 4 14V4.5Z" />
      <path d="M14 7.5h2v6.5a1.5 1.5 0 0 1-3 0" />
      <path d="M6.5 7.5h5M6.5 10h5M6.5 12.5h3" />
    </svg>
  );
}
