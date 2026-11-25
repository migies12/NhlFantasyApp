# Tokens

Current tokens live in `apps/web/src/app/globals.css`. This file records them plus the
planned additions, so a new token gets the same light and dark values everywhere.

## Existing (in globals.css)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--page` | `#f4f8fc` | `#0b1626` | Page (the ice) |
| `--surface-1` | `#ffffff` | `#11203a` | Panels, tables |
| `--surface-2` | `#eef3f9` | `#162845` | Table headers, chips, headshot backdrop |
| `--text-primary` | `#0f1e33` | `#e7eef7` | Body text |
| `--text-secondary` | `#52637a` | `#9aacc3` | Labels, meta |
| `--grid` | `#dce4ee` | `#243756` | Borders, dividers |
| `--navy` | `#0b2545` | `#071122` | Header, scoreboards |
| `--blue` | `#1d4ed8` | `#7aa7ff` | Link / action text, sorted column |
| `--red` | `#d3263a` | `#ff5b6c` | Live / danger / loss text |
| `--row-alt` | `#f8fbfe` | `#13243f` | Zebra rows |
| `--row-hover` | `#eaf1fb` | `#1a3156` | Row hover |
| `--series-1` | `#257de0` | `#338ced` | Chart series 1 |
| `--series-2` | `#f47230` | `#e76624` | Chart series 2 |
| `--ice` | `#ffffff` | `#142744` | Shot map ice |
| `--ice-line` | `#c9d6e6` | `#2c4268` | Shot map markings |
| `--rink-blue` | `#2f6fe0` | `#5b8fff` | Blue-line fills, rules, strip |
| `--rink-red` | `#d3263a` | `#ff5b6c` | Goal-line fills, rules, strip, active nav |

## Planned (add when first used, both modes together)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--win` | `#15803d` | `#4ade80` | Wins, positive deltas |
| `--warn` | `#b45309` | `#fbbf24` | DTD, pending waivers, projected |
| `--gold` | `#c9a227` | `#facc15` | First place, leaders |
| `--pp-fill` | `#1d4ed8` | `#1d4ed8` | Solid PP1 badge (stays saturated in dark) |
| `--pk-fill` | `#c21f33` | `#c21f33` | Solid PK1 / confirmed starter badge |
| `--btn-primary` | `#1d4ed8` | `#2f6fe0` | Primary button fill (white text) |

Text-on-colour contrast: white on `--pp-fill`, `--pk-fill`, `--btn-primary` and `--navy`
passes AA. `--warn` and `--gold` are for text on a 16% wash or for icons, never for
white text on a solid fill in light mode.

## Scale

- Spacing: 4px grid (Tailwind `1` = 4px). Prefer 2, 3, 4, 5, 6, 8.
- Radii: 5px badges, 6px chips / logo squares, 10px controls / buttons, 14px panels /
  tables, 16–20px heroes, full for people.
- Font sizes (rem): 0.75 meta, 0.8125 labels and headers, 0.9375 body and cells,
  1.35 section title, 2.25 big stat, 2–2.75 page title, 2.5–6 scores and jersey numbers.
