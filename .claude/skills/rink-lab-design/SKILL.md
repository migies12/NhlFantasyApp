---
name: rink-lab-design
description: Rink Lab's visual design style ("Card set", approved by Mig 2026-11-28). Use whenever building, restyling or reviewing any UI in apps/web (pages, components, Tailwind classes, globals.css, charts). The rules live in docs/DESIGN.md; read it before touching UI.
---

# Rink Lab design: "Card set"

Every UI change follows **[docs/DESIGN.md](../../../docs/DESIGN.md)**. Read it fully before you start.
The approved mock-up is `docs/design/card-set-preview.html` (open it in a browser). Tokens and shared
classes live in `apps/web/src/app/globals.css`.

The short version:

- Fresh-ice white (dark: deep navy) and blue-line ink do almost everything. Colour is rare and means something.
- Blue (`--blue`, `--blue-fill`) means "you can act": one solid blue button per view. Red means live or destructive.
- Team colours (`teamColor()`, `lib/jerseys.ts`) are thin stripes, the jersey art on the player card and the big
  number on a player page. PP/PK unit tags keep blue/red.
- Narrow page columns are centred in the frame (`mx-auto max-w-…`); text and tables inside stay left aligned.
- Big Shoulders Display (800/900) for names, scores and numbers; Archivo for everything you read.
- 6px buttons and controls, ink-underline tabs, flat tables with a 2px ink header rule, no pills, no shadows
  except on things that float, no cards inside cards.
- Reuse the shared pieces: `.btn`, `.tabs`/`.tab`, `.stat-table`, `.panel`, `.badge`, `.notice`, `.ctl`,
  `.jersey` (`<Jersey>`), `.centre-ice` (`<CentreIce>`), `.move-btn`/`.move-pop` (lineup Move popup),
  `.player-card` (`<PlayerCard>`), `.figs`, `.stepper`.
- Check light and dark, 375px wide and keyboard focus, and look at a screenshot before calling UI done.
