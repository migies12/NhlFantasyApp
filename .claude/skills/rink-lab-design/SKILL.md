---
name: rink-lab-design
description: Rink Lab's visual design system ("Game night"): a sportsbook-style, dark-first look with palette tokens, typography, spacing, pill buttons and tabs, stat tables, panels, matchup scoreboards, stat chips, live states, badges, headshots, team colours, dark and light mode, and do's and don'ts. Use whenever building, restyling or reviewing any UI in apps/web (pages, components, Tailwind classes, globals.css, charts), so new screens match instead of drifting to generic defaults.
---

# Rink Lab design system: "Game night"

Rink Lab should feel like a sportsbook app on game night: deep navy-black surfaces stacked
in layers, one bright action blue, a red lamp for anything live, green for wins, and big
condensed scoreboard numbers. Neat, clean and dense, never cluttered. It is a stats and
fantasy tool first, so legible numbers and calm structure beat decoration.

Source of truth: `apps/web/src/app/globals.css` (tokens and every shared class) and
`apps/web/src/app/layout.tsx` (fonts, header). Read both before changing UI. Reuse before
inventing: `references/components.md` lists the shared components and copy-ready patterns,
`references/tokens.md` every colour in both modes.

## Colour roles

Dark mode is the hero look; light mode mirrors the same roles. Mode follows the device
(`prefers-color-scheme`). Use tokens only.

| Role | Token | Used for |
|---|---|---|
| Page | `--page` | Background behind everything |
| Surfaces | `--surface-1` → `--surface-2` → `--surface-3` | Cards; chips, inputs, table hover; slot chips, headshot backdrop, bar tracks. Each layer is one step lighter (dark) or greyer (light) |
| Lines | `--grid` | 1px borders and dividers |
| Text | `--text-primary`, `--text-secondary`, `--text-muted` | Body; labels and meta; table headers, trailing scores, placeholders (muted is not for anything people must read) |
| Header | `--header` (`--navy`) | Top bar only |
| Action | `--action`, `--action-hover`, `--action-soft` | Primary buttons, active tab, selection, sorted column, your own row, points-share bar |
| Link | `--blue` | Inline text links |
| Live | `--live` | Live pill and dot, live game times |
| Loss / danger | `--red` | Losses, negative deltas, errors, destructive buttons |
| Win | `--win` | Wins, positive points, gains, W streaks |
| Warn | `--warn` | Day-to-day injuries, pending waivers, projected states |
| Gold | `--gold` | First place only |
| PP / PK fills | `--pp-fill`, `--pk-fill` | Solid unit badges, confirmed starter |
| Charts | `--series-1`, `--series-2` | Charts only, never buttons or avatars |

One action colour. Everything clickable that is "the thing to do" is `--action`; everything
else is a quiet surface button. Red means live or bad, green means good, gold means first.

## Typography

- **Barlow Condensed** (`font-display`, 600/700/800): the scoreboard voice. Page titles,
  section titles, scores, big stats, chip values, badges, ranks, jersey numbers.
- **Barlow** (`font-sans`, 400–700): body, labels, table cells, buttons, tabs.

| Role | Class / spec |
|---|---|
| Page title | `.page-title` Condensed 800, 2–2.75rem, line-height 1 |
| Score | `.score` Condensed 800, tabular; 2xl in lists, 4xl–6xl in heroes |
| Big stat | `.big-stat` Condensed 700, 2.25rem |
| Chip value | `.chip-value` Condensed 700, 1.35rem |
| Section title | `.section-title` Condensed 700, 1.3rem |
| Body | Barlow 400, 0.9375–1rem; `.lede` for intros |
| Stat label | `.stat-label` 500, 0.8125rem, secondary, sentence case |
| Table header | 0.75rem, 600, uppercase, 0.04em tracking, muted |

- Numbers that line up are tabular (`.num`, `.score`, `.stat-table`) and right-aligned (`.r`).
- Uppercase only for table headers, badge abbreviations (PP1, DTD) and the LIVE pill.
- Sentence case for everything else, buttons included ("Set my lineup").
- Hockey abbreviations (G, A, P, SOG, TOI, SV%, FPts) carry a `title` with the full name.

## Shape and space

- 4px grid. Page sections `space-y-6`/`space-y-8`, inside cards `gap-3`/`gap-4`.
- Radii by size: badges 6px, inputs 10px, chips 12px, cards and tables 16px, heroes 18px,
  buttons, tabs, pills and people fully round.
- Layered, not shadowed: depth comes from surface steps and 1px `--grid` borders. No drop
  shadows on cards (only menus and popovers).
- Your own things get `--action`: `.panel-hot` on your matchup card, `tr.mine` in tables.

## Components (classes in globals.css)

- **Header** (`layout.tsx`): `--header` bar, wordmark, `NavLink` pills (active pill is
  `bg-white/12`), user avatar and sign out. No other colours in the header.
- **League bar** (`app/leagues/[id]/layout.tsx`): crumb, league name, meta, status badge, and
  `LeagueTabs`. Every league page gets it for free; don't add back-links to the league.
- **Tabs** `.tabs` + `.tab`: segmented pills. Active via `aria-current="page"` (links) or
  `aria-pressed` (filters). Use for sections and for one-of-many filters (position, view).
- **Buttons** `.btn` (+ `.btn-primary`, `.btn-win`, `.btn-danger`, `.btn-ghost`, `.btn-sm`).
  `ui.tsx` exports `btnCls`, `primaryBtnCls`, `dangerBtnCls`, `smallBtnCls`. One primary per view.
- **Cards** `.panel` (`cardCls`), `.panel-blue` / `.panel-red` top rule, `.panel-hot` for yours,
  `.card-head` for a titled header row.
- **Matchup hero**: gradient card (`from-surface-2 to-surface-1`), status pill, both teams
  with logos, `.score` 5xl–6xl with the trailing side in `--text-muted`, a points-share bar
  (`--action` vs `--text-muted` on `--surface-3`), then a row of `.chip`s.
- **Scoreboard rows**: logo, name, score per team; trailing score muted; footer line with
  Final / LIVE / start date and a details link.
- **Chips** `.chip` + `.stat-label` + `.chip-value`: small labelled numbers, like odds buttons.
- **Live** `.live-pill` with `.live-dot` (pulses only when motion is allowed). Live game times in
  lineups are `--live`, semibold. Show LIVE only while games in the period are in progress.
- **Badges** `.badge` + `.badge-soft` / `.badge-action` / `.badge-win` / `.badge-warn` /
  `.badge-live`; unit badges and starters in `Badges.tsx` (solid = certain, outlined = tentative).
- **Stat tables** `.table-wrap` + `.stat-table`: sticky header, sticky first column, subtle
  zebra, `th.sorted` in `--action`. Points columns can be Condensed bold; positive points `text-win`.
- **Standings**: rank in Condensed, gold for 1st; W bold; streak green (W) or red (L); a 2px
  `--action` line under the last playoff spot.
- **Notices** `.notice` (+ `.notice-warn`) for confirmations and inline messages.
- **Forms** `.ctl` (`inputCls`): `--surface-2` fill, action focus ring. Scoring inputs sit in
  rows that light up with `--action-soft` when they score.
- **Headshots** (`PlayerHeadshot`): round, `--surface-3` backdrop, initials fallback. Sizes 24,
  30–40 in tables, 56 in cards, 96 in the player hero.

## Team colours

`teamColor()` in `lib/teamColors.ts` (fantasy teams use their manager's `accent`). Team colour is
identity, not UI: stripes (4–6px), a wash of at most 16% (`color-mix`), jersey numbers, logo
squares, chart series. Never text colour for copy, button or badge fills, or row backgrounds.
Dark clubs (TOR, WPG, CBJ, TBL, VAN, LAK, STL, BUF, NYR) need lifting on dark surfaces
(`color-mix(in srgb, <c> 60%, white)`). Always pair colour with a logo or abbreviation.

## Do

- Start from the shared classes and components; extend `globals.css` rather than repeating
  long Tailwind strings.
- Spend boldness in one place per page: the matchup score, the jersey number, the leader.
- Make the number people came for the biggest thing on the screen.
- Write empty states that say what's missing and what to do next.
- Keep focus visible (global `:focus-visible` ring in `--action`).
- Check 375px wide: tabs scroll sideways, heroes stack, tables scroll with the sticky column.
- Check light and dark before calling UI done, and look at a screenshot.

## Don't

- No raw hex or Tailwind palette colours (`text-red-600`) in components; add a token instead.
  Exceptions: white text on fixed fills, and `#03210f` ink on `.btn-win`.
- No second accent colour, gradient buttons, gradient text, glassmorphism or card shadows.
- No neon overload: green and red only where they mean win/loss or live.
- No cards in cards, and not one radius for everything.
- No caps eyebrows above headings, no emoji in UI chrome, no "→" bolted onto buttons
  (arrows are fine as prev/next controls and "details →" links).
- No load animations. Motion answers actions (150–200ms) and respects reduced motion;
  the live dot pulse is the one ambient motion.
- No new fonts, icon sets or UI libraries without asking Mig.

## Before you finish UI work

1. Tokens only; both modes checked.
2. Numbers tabular and right-aligned; abbreviations titled.
3. Shared classes used; one primary action.
4. Works at 375px; focus visible; text contrast at least 4.5:1.
5. Screenshot taken and looked at.
