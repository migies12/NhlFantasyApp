# Components and patterns

Shared pieces that already exist (reuse them):

| Need | Use | File |
|---|---|---|
| PP/PK unit badges | `UnitBadge`, `UnitBadges` | `components/Badges.tsx` |
| Goalie starter status | `StarterBadge` | `components/Badges.tsx` |
| Position chip | `PositionBadge` | `components/Badges.tsx` |
| NHL team logo (light/dark swap) | `TeamLogo` | `components/Badges.tsx` |
| Player photo | `PlayerHeadshot` | `components/Badges.tsx` |
| Person avatar / fantasy team logo | `Avatar`, `TeamLogo` | `components/Avatar.tsx` |
| Team colour | `teamColor(abbrev)` | `lib/teamColors.ts` |
| Form/button classes | `inputCls`, `btnCls`, `primaryBtnCls`, `FormError` | `components/ui.tsx` |
| Top-bar link | `NavLink` | `components/NavLink.tsx` |
| Charts | `RollingChart`, `ShotMap` | `components/` |

Note the two `TeamLogo`s: `Badges.tsx` is the NHL club logo, `Avatar.tsx` is a fantasy team's.

## Page header

```tsx
<header className="flex flex-wrap items-end justify-between gap-3">
  <div>
    <h1 className="page-title">{league.name}</h1>
    <p className="lede mt-2">{teams.length} teams, head-to-head points</p>
  </div>
  <div className="flex gap-2">{/* one primary, rest secondary */}</div>
</header>
```

## Panel with a stat grid

```tsx
<section className="panel panel-blue">
  <h2 className="section-title">This week</h2>
  <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-[var(--grid)] bg-[var(--grid)]">
    {stats.map(([label, value]) => (
      <div key={label} className="bg-[var(--surface-1)] px-4 py-3">
        <dt className="stat-label">{label}</dt>
        <dd className="big-stat mt-1">{value}</dd>
      </div>
    ))}
  </dl>
</section>
```

## Stat table row with player cell

```tsx
<div className="table-wrap">
  <table className="stat-table">
    <thead><tr>
      <th className="sticky-col">Player</th>
      <th className="r" title="Goals">G</th>
      <th className="r sorted" title="Fantasy points">FPts</th>
    </tr></thead>
    <tbody>
      <tr>
        <td className="sticky-col">
          <span className="flex items-center gap-3">
            <PlayerHeadshot src={p.headshotUrl} name={p.name} size={40} />
            <span className="min-w-0">
              <Link href={`/players/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <TeamLogo src={p.logoUrl} size={16} />{p.team} <PositionBadge pos={p.pos} />
              </span>
            </span>
          </span>
        </td>
        <td className="r">{p.goals}</td>
        <td className="r sorted">{p.fpts.toFixed(1)}</td>
      </tr>
    </tbody>
  </table>
</div>
```

## Matchup scoreboard (H2H)

```tsx
<article className="overflow-hidden rounded-[14px] bg-[var(--navy)] text-white">
  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-4">
    <TeamSide team={home} />
    <div className="flex items-center gap-3 font-display text-4xl font-extrabold leading-none tabular-nums sm:text-5xl">
      <span className={homeLeads ? "text-white" : "text-white/55"}>{home.points.toFixed(1)}</span>
      <span className="text-base text-white/45">vs</span>
      <span className={homeLeads ? "text-white/55" : "text-white"}>{away.points.toFixed(1)}</span>
    </div>
    <TeamSide team={away} align="right" />
  </div>
  <footer className="flex justify-between bg-white/5 px-4 py-2 text-xs text-white/70">
    {live ? <LiveLamp /> : <span>Final</span>}
    <span>{periodLabel}</span>
  </footer>
</article>
```

`TeamSide`: fantasy `TeamLogo` (40px) + name (600) + record line (`text-xs text-white/65`).
`LiveLamp`: `<span className="inline-flex items-center gap-1.5 font-bold tracking-wider"><span className="h-2 w-2 rounded-full bg-[#ff3b4e] shadow-[0_0_0_3px_rgba(255,59,78,.3)]" />LIVE</span>`.

## Team-colour hero

```tsx
<div
  className="relative overflow-hidden rounded-2xl border border-[var(--grid)] bg-[var(--surface-1)] p-5 sm:p-6"
  style={{ backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${c} 16%, transparent), transparent 55%)` }}
>
  <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: c }} />
  …
</div>
```

## Status badges (follow the jersey-patch spec)

```tsx
const base = "inline-block rounded-[5px] px-1.5 py-px font-display text-[12px] font-bold leading-4 tracking-wide";
// DTD:  `${base} bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn)]`
// IR:   `${base} bg-[var(--red)] text-white`
// WAIV: `${base} text-[var(--warn)] ring-[1.5px] ring-inset ring-[var(--warn)]`
```

## Deltas

```tsx
<span className={`num text-sm font-semibold ${d >= 0 ? "text-[var(--win)]" : "text-[var(--red)]"}`}>
  {d >= 0 ? "▲" : "▼"} {Math.abs(d).toFixed(1)}
</span>
```
