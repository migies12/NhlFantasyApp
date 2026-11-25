# Tokens ("Game night")

All tokens live in `apps/web/src/app/globals.css`. Every new token gets a light and a dark
value in the same commit.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--page` | `#eef2f7` | `#070d18` | Page |
| `--surface-1` | `#ffffff` | `#0f1a2c` | Cards, tables |
| `--surface-2` | `#f3f6fa` | `#15223a` | Chips, inputs, secondary buttons, hero gradient top |
| `--surface-3` | `#e6ecf4` | `#1d2d48` | Slot/position chips, headshot backdrop, bar tracks |
| `--grid` | `#dfe6ef` | `#1f2f4a` | Borders, dividers |
| `--text-primary` | `#0b1628` | `#eef3fa` | Body |
| `--text-secondary` | `#56677f` | `#8fa0b9` | Labels, meta |
| `--text-muted` | `#8393a8` | `#62748f` | Table headers, trailing scores, placeholders |
| `--header` / `--navy` | `#0a1424` | `#050a13` | Top bar |
| `--action` | `#1f63e6` | `#2f7bff` | Primary buttons, active tabs, selection |
| `--action-hover` | `#1a55c7` | `#4a8cff` | Primary hover |
| `--action-soft` | 10% action | 16% action | Your row, scoring rows, focus ring |
| `--blue` | `#1f56c8` | `#7fb0ff` | Text links, PP2 outline |
| `--live` | `#e0213a` | `#ff3b4e` | Live pill, dot, live game times |
| `--red` | `#d3263a` | `#ff5d6e` | Losses, errors, destructive, PK2 outline |
| `--win` | `#0f9d58` | `#2ee58a` | Wins, positive points |
| `--warn` | `#b86e00` | `#ffb020` | DTD, waivers, projected |
| `--gold` | `#b48a00` | `#ffd34d` | First place |
| `--pp-fill` | `#1f63e6` | `#1f63e6` | Solid PP1 badge |
| `--pk-fill` | `#d3263a` | `#d3263a` | Solid PK1 / confirmed starter |
| `--row-alt` | `#fafbfd` | `#0d1828` | Zebra rows |
| `--row-hover` | `#f0f5fc` | `#14223a` | Row hover |
| `--series-1` | `#257de0` | `#338ced` | Chart series 1 only |
| `--series-2` | `#f47230` | `#e76624` | Chart series 2 only |
| `--ice`, `--ice-line` | `#ffffff`, `#c9d6e6` | `#142744`, `#2c4268` | Shot map rink |
| `--rink-blue`, `--rink-red` | `#2f6fe0`, `#d3263a` | `#5b8fff`, `#ff5b6c` | Shot map markings, wordmark |

Contrast: white text passes AA on `--action`, `--pp-fill`, `--pk-fill`, `--header` and `--live`.
`--warn`, `--win` and `--gold` are text or icon colours (or text on their own 16% wash), never
white-text fills, except `.btn-win`, which uses dark ink `#03210f`.

## Scale

- Spacing: 4px grid (Tailwind `1` = 4px).
- Radii: 6px badges, 10px inputs, 12px chips and notices, 16px cards and tables, 18px heroes,
  full for buttons, tabs, pills, people.
- Font sizes (rem): 0.72–0.75 meta and table headers, 0.8125 labels, 0.875 buttons and tabs,
  0.9375 body and cells, 1.3 section titles, 1.35 chip values, 2.25 big stats, 2–2.75 page
  titles, 2.5–3.75 hero scores.
