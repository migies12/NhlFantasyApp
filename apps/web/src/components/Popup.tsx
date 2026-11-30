"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The small popup frame shared by player-row popups (points breakdown, player news): anchored under the button
 * that opened it, a title and one context line, a close button, Escape or a click outside closes it and returns
 * focus. Under 640px it becomes a bottom sheet over a scrim (docs/DESIGN.md "Move button and popup").
 * The body goes in `children`; `className` adds the popup's own styles (`pts-pop`, `news-pop`).
 */
export function AnchoredPopup({
  anchor,
  title,
  context,
  live = false,
  label,
  width = 300,
  align = "end",
  className = "",
  onClose,
  children,
}: {
  anchor: HTMLElement | null;
  title: ReactNode;
  context?: ReactNode;
  /** Puts the red live dot before the context line. */
  live?: boolean;
  /** Accessible name for the dialog. */
  label: string;
  width?: number;
  /** Line the popup up with the button's right edge ("end", for numbers in right-aligned columns) or left edge ("start"). */
  align?: "start" | "end";
  className?: string;
  onClose: (returnFocus: boolean) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      if (!anchor) return;
      const b = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      // Lines up with the button's right (or left) edge, unless that would run off either side of the window.
      const want = align === "end" ? b.right - width : b.left;
      setPos({ top: window.scrollY + b.bottom + 6, left: window.scrollX + Math.max(8, Math.min(want, vw - width - 8)) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor, width, align]);

  const placed = pos != null;
  useEffect(() => {
    if (placed) ref.current?.querySelector<HTMLButtonElement>("button.x")?.focus();
  }, [placed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(true);
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [anchor, onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      <div className="scrim" aria-hidden onClick={() => onClose(true)} />
      <div ref={ref} className={`popup ${className}`} role="dialog" aria-modal="false" aria-label={label} style={pos ? { ...pos, width } : { visibility: "hidden", width }}>
        <div className="hd">
          <div className="min-w-0">
            <b>{title}</b>
            {context && <small className={live ? "live" : undefined}>{context}</small>}
          </div>
          <button type="button" className="x" aria-label="Close" onClick={() => onClose(true)}>×</button>
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}
