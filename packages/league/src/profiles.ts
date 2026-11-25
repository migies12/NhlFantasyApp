/** Pure rules for profiles, team branding and uploaded images. */
import { LeagueError } from "./errors";

export const ACCENT_COLORS = [
  { value: "#c8102e", label: "Goal-light red" },
  { value: "#0b5cad", label: "Blue line" },
  { value: "#1f7a4d", label: "Pine green" },
  { value: "#f2a900", label: "Gold" },
  { value: "#6b3fa0", label: "Purple" },
  { value: "#e3591c", label: "Orange" },
  { value: "#00838f", label: "Teal" },
  { value: "#111111", label: "Black" },
] as const;

export const IMAGE_LIMITS = { maxBytes: 200_000, types: ["image/webp", "image/jpeg", "image/png"] as const };
export type ImagePurpose = "avatar" | "team_logo";

const clean = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");

function optionalText(v: unknown, field: string, max: number): string | null {
  const s = clean(v);
  if (!s) return null;
  if (s.length > max) throw new LeagueError("invalid_input", `${field} must be ${max} characters or fewer.`);
  return s;
}

export interface ProfileInput {
  name?: unknown;
  tagline?: unknown;
  favoriteTeamId?: unknown;
  accentColor?: unknown;
}

export function parseProfile(input: ProfileInput) {
  const name = clean(input.name);
  if (!name) throw new LeagueError("invalid_input", "Name is required.");
  if (name.length > 40) throw new LeagueError("invalid_input", "Name must be 40 characters or fewer.");
  const fav = input.favoriteTeamId === "" || input.favoriteTeamId == null ? null : Number(input.favoriteTeamId);
  if (fav !== null && !Number.isInteger(fav)) throw new LeagueError("invalid_input", "Pick a team from the list.");
  const accent = clean(input.accentColor) || null;
  if (accent !== null && !/^#[0-9a-f]{6}$/i.test(accent)) throw new LeagueError("invalid_input", "Accent color must look like #1f7a4d.");
  return { name, tagline: optionalText(input.tagline, "Tagline", 80), favoriteTeamId: fav, accentColor: accent?.toLowerCase() ?? null };
}

export function parseTeamBranding(input: { name?: unknown; abbrev?: unknown; motto?: unknown }) {
  const name = clean(input.name);
  if (!name) throw new LeagueError("invalid_input", "Team name is required.");
  if (name.length > 60) throw new LeagueError("invalid_input", "Team name must be 60 characters or fewer.");
  const abbrev = clean(input.abbrev).toUpperCase() || null;
  if (abbrev !== null && !/^[A-Z0-9]{2,4}$/.test(abbrev)) throw new LeagueError("invalid_input", "Abbreviation must be 2 to 4 letters or numbers.");
  return { name, abbrev, motto: optionalText(input.motto, "Motto", 80) };
}

/** Checks the declared type, size and the file's magic bytes, so only real images are stored. */
export function validateImage(contentType: string, bytes: Uint8Array): void {
  if (!(IMAGE_LIMITS.types as readonly string[]).includes(contentType)) throw new LeagueError("invalid_input", "Use a JPEG, PNG or WebP image.");
  if (bytes.length === 0) throw new LeagueError("invalid_input", "The image is empty.");
  if (bytes.length > IMAGE_LIMITS.maxBytes) throw new LeagueError("invalid_input", "The image is too large after resizing (max 200 KB).");
  const b = bytes;
  const ok =
    (contentType === "image/jpeg" && b[0] === 0xff && b[1] === 0xd8) ||
    (contentType === "image/png" && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) ||
    (contentType === "image/webp" && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP");
  if (!ok) throw new LeagueError("invalid_input", "That file isn't a valid image.");
}

export const imageUrl = (id: string | null | undefined) => (id ? `/api/images/${id}` : null);

/** Two-letter fallback shown when someone has no photo. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1]![0] : "")).toUpperCase();
}
