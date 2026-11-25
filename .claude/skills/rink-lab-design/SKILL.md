---
name: rink-lab-design
description: Rink Lab's visual design system ("Arena night"): palette tokens, typography, spacing, radii, stat tables, panels, matchup scoreboards, badges, headshots, team colours, dark mode, and do's and don'ts. Use whenever building, restyling or reviewing any UI in apps/web (pages, components, Tailwind classes, globals.css, charts), so new screens match the hockey look instead of generic defaults.
---

# Rink Lab design system: "Arena night"

Rink Lab should feel like a hockey arena at game time: a clean sheet of ice, a navy
scoreboard overhead, and the rink markings as the only strong colours. It is a stats
and fantasy tool first, so density, legible numbers and calm structure beat decoration.

The source of truth is `apps/web/src/app/globals.css` (tokens and shared classes) and
`apps/web/src/app/layout.tsx` (fonts, header, rink strip). Read both before changing UI.
Reuse what exists before inventing: see `references/components.md` for the shared
components and copy-ready patterns.

## The one idea

The rink is the palette. Everything maps to something on or around the ice:

| Rink thing | Token | Used for |
|---|---|---|
| The ice | `--page` | Page background |
| Boards / glass | `--surface-1`, `--surface-2` | Panels, table headers, chips |
| Puck / scoreboard | `--navy` | Top bar, matchup scoreboards, the darkest emphasis |
| Blue line | `--blue` (text), `--rink-blue` (fills, rules) | Links, primary actions, selection, sorted column, power play |
| Goal line / goal light | `--red` (text), `--rink-red` (fills, rules) | Live, active nav, penalty kill, destructive, losses, confirmed starter |
| Chart series | `--series-1`, `--series-2` | Charts only, validated data-viz pair. Never for buttons or avatars in new code |

Semantic additions (add to `globals.css` with light and dark values when first needed;
values in `references/tokens.md`):

- `--win` green: wins, positive deltas, "added" activity.
- `--warn` amber: day-to-day injuries, pending waivers, "projected" (not confirmed) states.
- `--gold`: first place, category leaders, trophies. Use rarely; it is a medal, not an accent.

Blue and red carry meaning (PP vs PK, action vs live/danger). Never use them as
interchangeable decoration.

## Typography

Two families, already loaded in `layout.tsx` via `next/font`:

- **Barlow Condensed** (`font-display`, 600/700/800): the scoreboard voice. Page titles,
  section titles, big numbers, jersey numbers, badges, scores.
- **Barlow** (`font-sans`, 400–700): everything else: body, labels, table cells, buttons.

Scale (use the classes, don't re-create them with ad hoc sizes):

| Role | Class / spec |
|---|---|
| Page title | `.page-title` Condensed 800, clamp(2rem → 2.75rem), line-height 1 |
| Score / jersey number | Condensed 800, 2.5–6rem, tabular |
| Big stat | `.big-stat` Condensed 700, 2.25rem, tabular |
| Section title | `.section-title` Condensed 700, 1.35rem |
| Body | Barlow 400, 0.9375–1rem, `.lede` for intros (max 68ch, secondary colour) |
| Table cell | 0.9375rem, tabular |
| Stat label | `.stat-label` Barlow 500, 0.8125rem, secondary colour, sentence case |
| Table header | 0.8125rem, 600, uppercase, 0.02em tracking (the one place caps are standard) |

Rules:
- Every number that can line up with another number uses tabular figures (`.num`,
  `.big-stat`, `.stat-table` already do). Right-align numeric columns (`.r`).
- Uppercase is reserved for table headers, badge abbreviations (PP1, DTD, IR) and the
  LIVE lamp. No tracked-out caps eyebrow above every heading.
- Sentence case everywhere else, including buttons ("Add player", not "Add Player").
- Write stat abbreviations the way hockey fans do (G, A, P, +/-, PIM, SOG, TOI, SV%,
  GAA, FPts) and give each a `title` with the full name.

## Spacing, radii, elevation

- 4px grid. Common steps: 4, 8, 12, 16, 20, 24, 32. Page sections are `space-y-8`;
  inside a panel `gap-3`/`gap-4`. Main container is `max-w-7xl px-4 py-8` (from layout).
- Radii have a hierarchy, small things get small corners:
  badges 5px, position chips and team logo squares 6px, controls and buttons 10px,
  panels and tables 14px, hero cards 16–20px (`rounded-2xl`), headshots and avatars full.
- Flat by default: 1px `--grid` borders, no drop shadows on cards. Only the sticky
  header and menus/popovers float (`shadow-sm` / `shadow-lg`).
- Touch targets at least 40px tall (`.ctl` has `min-height: 2.5rem`).

## Components

**Panels** (`.panel`): white surface, 1px grid border, 14px radius. A 3px top rule says
what kind of panel it is: `.panel-blue` for your stuff and neutral info, `.panel-red` for
live, alerts or things needing action. Most panels have no rule. Don't nest panels.

**Stat tables** (`.table-wrap` + `.stat-table`): sticky header on `--surface-2`, zebra
rows, hover row, sticky first column (`.sticky-col`) for the player. The sorted column
gets `th.sorted` (blue text, 2px blue underline) and bold cells. Rows are 48–56px when
they hold a headshot (36–40px). Keep tables the densest thing on the page; no cards
inside rows.

**Player cell**: headshot (36–40px) + name (600) + a meta line under it in secondary text
(team abbrev, position chip, injury badge). Name links to `/players/:id`.

**Headshots** (`PlayerHeadshot` in `components/Badges.tsx`): always round, `--surface-2`
backdrop, 1px grid ring, `object-top`, initials fallback in Condensed. Sizes: 24 (inline
text), 32 (dense lists), 36–40 (tables), 56 (cards), 96 (player hero). Optional team dot:
a 12px circle in the team colour at bottom-right with a 2px `--surface-1` ring.

**Badges = jersey patches** (`UnitBadge`, `StarterBadge`, `PositionBadge`): Condensed bold
12–13px, 5px corners, 1px vertical padding. Unit 1 / confirmed is solid, unit 2 /
projected is outlined (1.5px inset ring) or dashed. Status badges: DTD on a 16% `--warn`
wash with `--warn` text, IR/OUT solid `--red`, waivers outlined `--warn`. New badges follow
the same solid = certain, outlined = tentative logic.

**Buttons**: primary is solid `--blue` with white text; secondary is `--surface-1` with a
grid border; destructive is outlined `--red` (solid red only in a confirm step). 10px
radius, 600 weight, `px-3.5 py-2`. One primary per view. Label says exactly what happens.

**Matchup scoreboard** (H2H, new): a navy card in both modes. Team logo square + name +
record (W–L–T, standing) on each side, scores in Condensed 800 in the middle. The leading
score is white, the trailing one `white/55`. A footer strip (`bg-white/5`) for period
dates and a LIVE lamp (red dot with a soft glow + "LIVE") only while games are in
progress. This is the one place a dark block sits inside light pages; don't reuse the
navy card for anything that isn't a score.

**Big-stat tiles**: `.stat-label` above `.big-stat`, optional delta below in `--win` (▲) or
`--red` (▼) with a sign. Group them in a hairline grid (`gap-px` on a `--grid`
background) like the player hero does, rather than separate floating cards.

**Charts**: use `--series-1`/`--series-2`, `--grid` gridlines, tabular axis labels, no
chart borders. Follow the dataviz skill for anything beyond the existing charts.

**Header**: navy bar, `Wordmark`, `NavLink`s with a 3px goal-red underline for the active
section, then the rink strip (blue, red, blue lines). Don't add colours to the header.

## Team colours

`TEAM_COLORS` / `teamColor()` in `apps/web/src/lib/teamColors.ts` (fantasy teams have
their own `accent`). Team colour is identity, not UI, so it stays at the edges:

- Allowed: a 4–6px stripe (top or left edge of a hero), a background wash of at most 16%
  via `color-mix(in srgb, <color> 16%, transparent)`, jersey numbers, the headshot team
  dot, logo squares with white initials, chart series when comparing teams.
- Not allowed: text colour for body copy, button or badge fills, table row backgrounds,
  anything that must pass contrast on its own.
- Dark clubs (TOR, WPG, CBJ, TBL, VAN, LAK, STL, BUF, NYR) vanish on dark surfaces. In
  dark mode lift them: `color-mix(in srgb, <color> 60%, white)` for numbers and stripes.
  Light clubs (SEA, UTA, VGK, BOS, PIT, NSH) need a dark text colour if text sits on them.
- Always pair team colour with the logo or abbreviation; colour alone never identifies a team.

## Dark mode

Dark mode follows the OS (`prefers-color-scheme`) through the tokens in `globals.css`.

- Use tokens (`var(--…)`) for every colour. A raw hex in a component breaks dark mode;
  the exceptions are the navy scoreboard internals and white text on fixed fills.
- Every new token gets a dark value in the same commit. Dark surfaces are deep navy
  (`#0b1626` page, `#11203a` panels), never pure black or neutral grey.
- In dark mode text accents get lighter (`--blue` `#7aa7ff`, `--red` `#ff5b6c`), but solid
  badge fills (PP1, PK1) stay saturated so white text keeps its contrast.
- NHL logos have `_light`/`_dark` variants; use `TeamLogo` from `Badges.tsx`, which swaps them.
- Check both modes before calling UI done (toggle the OS appearance, or emulate
  `prefers-color-scheme` in the browser).

## Do

- Start from the existing classes (`.panel`, `.stat-table`, `.page-title`, `.big-stat`,
  `.ctl`, `.link`) and shared components (`Badges.tsx`, `Avatar.tsx`, `ui.tsx`).
- Spend boldness in one place per page: the player hero's jersey number, the matchup
  score, the standings leader. Keep the rest quiet.
- Lead with the number people came for, sized like a scoreboard.
- Give every abbreviation, badge and icon-only control a `title` or `aria-label`.
- Keep visible focus (`:focus-visible` blue outline is global; don't remove it).
- Design the empty and error states: say what's missing and the next action ("No
  players on waivers. Drop someone to add a free agent.").
- Make it work at 375px wide: tables scroll horizontally with the sticky player column,
  stat grids drop to 3 columns, header nav scrolls.

## Don't

- Don't use raw hex or Tailwind palette colours (`text-red-600`, `bg-blue-500`) in components.
- Don't use `--series-1` for buttons or avatars in new code (chart colour, not brand).
- Don't add drop shadows, glassmorphism, gradient buttons or gradient text.
- Don't put cards inside cards, or give everything the same radius.
- Don't use team colours as UI colours, or red/blue as decoration.
- Don't add a caps eyebrow above headings, emoji in UI, or "→" on buttons.
- Don't animate on load. Motion only answers an action (sort, expand, a pick landing in
  the draft room), 150–200ms, and respects `prefers-reduced-motion`.
- Don't introduce new fonts, icon sets or UI libraries without asking Mig.

## Known inconsistencies (fix when you touch these files)

- `components/ui.tsx`: `btnCls`/`primaryBtnCls` use 4px `rounded` and `--series-1`;
  `cardCls` is `rounded-lg` with no surface. Move them to 10px buttons on `--blue` and
  to the `.panel` style.
- `components/Badges.tsx`: PP1/PK1/confirmed starter hard-code `#1d4ed8`/`#c21f33`; move
  to tokens (`--pp-fill`, `--pk-fill`).
- `components/ui.tsx` `FormError` uses `text-red-600`; use `--red`.
- League pages (`app/leagues/**`) use `text-2xl font-semibold` headings instead of
  `.page-title` / `.section-title`, and plain cards instead of `.panel`.
- `Avatar.tsx` falls back to `--series-1` for accent-less users.

Only restyle these as part of a task that already touches them, or when Mig asks.

## Before you finish UI work

1. Tokens only, both modes checked.
2. Numbers tabular and right-aligned; abbreviations have titles.
3. Radii follow the hierarchy; no new shadows.
4. Works at 375px; focus visible; contrast at least 4.5:1 for text.
5. Took a screenshot (light and dark) and looked at it.
