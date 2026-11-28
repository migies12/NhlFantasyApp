# Rink Lab design style: "Card set"

Mig approved this style on 2026-11-28. Every thread that builds or changes UI in `apps/web`
follows it. The reference mock-up is `docs/design/card-set-preview.html` (open it in a browser).
The source of truth for tokens and shared classes is `apps/web/src/app/globals.css`.

## The idea

Rink Lab is a hockey card set. Every player you own is a card. The front of the card says who
he is, and the back of the card has his numbers. The app around the cards is fresh ice: white,
calm and quiet, with dark blue-line ink doing almost all the work.

Mig's feedback that shaped it: **keep the colour down.** The first draft had too many contrasting
colours, so colour is now rare and always means something.

## Colour

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--ice` | `#ffffff` | `#0a1628` | Page and surfaces |
| `--boards` | `#f2f6fa` | `#0f1f36` | Quiet fills: hover row, current row, chips, jersey chip |
| `--glass` | `#e3ebf3` | `#1a2d4a` | Card frame, avatar, empty meter track |
| `--line` | `#d6e0eb` | `#22385a` | Hairlines and control borders |
| `--ink` | `#0e2148` | `#e8f0fa` | Text, table header rule, active tab underline |
| `--ink-2` | `#4b5d7a` | `#9db0c9` | Secondary text, position letters, trailing score |
| `--ink-3` | `#7d8ca3` | `#6c809d` | Muted: zero values, "No game", hints |
| `--blue` / `--blue-fill` | `#1747c4` | `#6e9cff` / `#3b6ff0` | The one action colour: primary button, links, meters, focus ring |
| `--red` | `#d1202f` | `#ff5a66` | The logo dot and the live-game dot. Destructive actions. Nothing else. |
| `--win` | `#0b7a43` | `#3fd68a` | Positive deltas, wins |
| `--gold` | `#9a6b00` | `#f2c14e` | League-best marks, first place, day-to-day tag. A medal: use rarely. |

Rules:

- Ink on white does almost everything. If a screen looks colourful, something is wrong.
- **Blue means "you can act".** One solid blue button per view (the primary action).
- **Red means "live" or "destructive".** A 7px dot before a game in progress, never red text for whole rows or labels.
- Team colours are identity, not UI. They appear only as thin stripes: the 3px bar under a
  jersey chip, the 4px rule above a name band on a player card, the jersey art on the card front.
  Never as text colour, button fill, row background or large block.
- Rink markings in the matchup header are faint: blue lines and the red centre line at
  about 22 to 30% strength.
- Active tabs and nav are marked with an ink underline (2 to 3px), not colour.
- Every colour is a token. No raw hex or Tailwind palette colours in components, except team
  colours from `teamColor()`. Every new token gets a dark value in the same commit.

## Type

Two families, loaded with `next/font/google` in `layout.tsx`:

- **Big Shoulders Display** (800 and 900): the arena-signage voice. Player names in lists and
  heroes, team names, scores, big stats, position letters, jersey numbers, section titles.
- **Archivo** (400 to 700): everything you read. Body, labels, table cells, buttons, controls.

| Role | Spec |
|---|---|
| Matchup score | Big Shoulders 900, clamp(56px, 7.5vw, 96px), line-height 0.9 |
| Page or player title | Big Shoulders 900, clamp(40px, 5vw, 60px), line-height 1 |
| Team name in matchup | Big Shoulders 900, clamp(28px, 3.4vw, 44px) |
| Section title ("Lineup") | Big Shoulders 900, 34px |
| Big stat | Big Shoulders 900, clamp(32px, 3.6vw, 44px), label in Archivo 13px `--ink-2` under it |
| Player name in a row | Big Shoulders 800, 21px, meta line in Archivo 13px `--ink-2` under it |
| Position letter in a slot column | Big Shoulders 900, 24px, `--ink-2` |
| Body | Archivo 15.5px, line-height 1.5 |
| Table header | Archivo 13px, 600, `--ink-3`, sentence case, 2px `--ink` rule under the header row |

- All numbers use tabular figures (set on `body`). Numeric columns are right-aligned.
- Sentence case everywhere. No all-caps labels, no tracked-out eyebrows above headings.
- Use hockey abbreviations (G, A, PTS, PPP, SOG, BLK, TOI, SV%, GAA, FP/G) with a `title` giving the full name.

## Shape and space

- Square for data, round only for cards. Radii: tags 3px, jersey chip 3px, buttons and
  controls 6px, popovers 10px, player card 14px, matchup header 28px (20px on phones).
- No drop shadows, except things that float (popover, bottom sheet, sticky header if needed).
- No cards inside cards. Tables sit directly on the page, not in a boxed panel.
- Rows that hold a player are 58px tall. Group rows (Forwards, Defence, Utility, Goalies,
  Bench) are small 13px `--ink-2` labels, not coloured bands.
- Content is left aligned, max width 1240px, side padding max(3vw, 14px).
- Buttons and controls are at least 40px tall (44px inside popovers and on phones).

## Signature components

**Top bar.** White, 1px `--line` under it. Wordmark "Rink Lab" in Big Shoulders 900 with the red
puck dot. Nav links in Archivo 600 `--ink-2`; the current section is `--ink` with a 2px ink underline.

**League bar and tabs.** League name in bold, season and format in `--ink-2`. Tabs are text with
an ink underline on the active one and a 1px `--line` rule under the row. Scroll sideways on phones.

**Matchup header (centre ice).** The one bold thing on the team page. Your team on the left,
opponent on the right: team name, manager and record, the score, then "Projected X, N games
left". The leading score is `--ink`, the trailing one `--ink-2`. Between them: faint blue lines
and a faint red centre line, with a faceoff circle showing the week, day and days left. Under it,
a single win-chance meter in `--blue-fill`. On phones the circle and blue lines drop, leaving
two halves split by the faint red line.

**Jersey chip.** A 38 by 42px `--boards` square with the jersey number in Big Shoulders 800
`--ink`, and a 3px team-colour bar along the bottom. Use it wherever a player appears in a
list. NHL headshots can sit beside it where they help, but the chip is the identity mark.

**Lineup.** Columns: Slot, Player, Tonight, Fan pts, Move. Live games show a red dot then the
game in `--ink`. No game and zero points are `--ink-3`.

**Move button and popup (lineup moves).** Each row has a "Move" button (with a small caret)
instead of a dropdown, the way ESPN does it. It opens a popup anchored under the button:

- Title: "Move <player> from <slot>".
- One option per slot the player can legally go to: slot letter, who is there now (with their
  game), and "Swap" or "Move here". Only legal moves are listed: the player fits the target
  slot and the current occupant fits the player's slot. Bench is always offered for starters.
- Picking one moves the players at once, briefly highlights both rows, and shows
  "Unsaved changes" beside Save lineup. Escape, clicking outside or pressing Move again closes it
  and returns focus to the button. While open, the button is filled `--ink` and the row is `--boards`.
- On phones (under 640px) the popup is a bottom sheet over a dim scrim.
- The same pattern is used anywhere else a player is placed into a slot (draft room, add/drop,
  trades with drops, IR).

**Player card (player page hero).** Left: the card front, a 2.5:3.5 card with a `--glass`
frame, jersey art in team colours with the number, an ink position flag on the right edge, and
a white name band with a 4px team-colour rule above it. Right: the "card back": the name as the
page title, a one-line description in `--ink-2`, a row of four big stats between a 2px ink rule
and a hairline, then tabs and the season-by-season table. The current season row is bold on
`--boards`. League-best marks are `--gold`.

**Tags.** Small 12px 700 Archivo on a 18% wash of their colour: day to day uses `--gold`,
injured/out uses `--red`, waivers uses `--ink-2` on `--boards`.

## Motion

Keep it small and only in answer to an action: a row flash after a move, the popup opening,
press states. The one exception is the scores easing in on the matchup header on load.
Everything turns off under `prefers-reduced-motion`.

## Do

- Reuse the shared classes in `globals.css` and the shared components before inventing new ones.
- Spend boldness in one place per page (the matchup score, the player card). Keep the rest quiet.
- Write copy in plain language and sentence case. A button says what happens ("Save lineup").
- Design empty states: say what's missing and what to do next.
- Check 375px wide, keyboard focus, and both light and dark mode before calling UI done.
  Take a screenshot and look at it.

## Don't

- Don't add colour for decoration. No coloured section bands, gradients, glows or coloured text for emphasis.
- Don't use red or blue for anything other than live/destructive and action.
- Don't use pill buttons, rounded "SaaS cards" with shadows, or the old navy scoreboard blocks.
- Don't use dropdown selects for lineup moves; use the Move popup.
- Don't add new fonts, icon sets or UI libraries without asking Mig.

## Before you finish UI work

1. Tokens only, light and dark both checked.
2. Numbers tabular and right-aligned; abbreviations have titles.
3. Colour count check: on a typical screen, only ink, one blue button, live dots and team stripes.
4. Works at 375px; focus visible; text contrast at least 4.5:1.
5. Screenshot taken and looked at.
