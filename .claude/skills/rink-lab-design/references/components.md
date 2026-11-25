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
| Form/button classes | `inputCls`, `btnCls`, `primaryBtnCls`, `dangerBtnCls`, `smallBtnCls`, `cardCls`, `FormError` | `components/ui.tsx` |
| League section tabs | `LeagueTabs` (rendered by the league layout) | `components/league/LeagueTabs.tsx` |
| Standings table | `StandingsTable` | `components/league/StandingsTable.tsx` |
| Top-bar link | `NavLink` | `components/NavLink.tsx` |
| Charts | `RollingChart`, `ShotMap` | `components/` |

Note the two `TeamLogo`s: `Badges.tsx` is the NHL club logo, `Avatar.tsx` is a fantasy team's.

## Page header

```tsx
<header className="flex flex-wrap items-end justify-between gap-3">
  <div>
    <h1 className="page-title">Standings</h1>
    <p className="lede mt-2">Top 4 make the playoffs.</p>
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

## Matchup hero (see `app/leagues/[id]/matchups/[matchupId]/page.tsx`)

```tsx
<section className="rounded-[18px] border border-[var(--grid)] bg-gradient-to-b from-[var(--surface-2)] to-[var(--surface-1)] p-4 sm:p-5">
  <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
    {live ? <span className="live-pill"><span className="live-dot" />Live</span> : <span className="badge badge-soft">Final</span>}
    <span>Week 8, Nov 23 – Nov 29</span>
  </div>
  <div className="mt-4 grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
    <Header side={home} />
    <div className="score flex items-center gap-3 text-5xl sm:text-6xl">
      <span className={awayLeads ? "text-[var(--text-muted)]" : ""}>{home.toFixed(1)}</span>
      <span className="text-xl text-[var(--text-muted)]">–</span>
      <span className={homeLeads ? "text-[var(--text-muted)]" : ""}>{away.toFixed(1)}</span>
    </div>
    <Header side={away} right />
  </div>
  {/* points-share bar */}
  <div className="mt-4 flex h-2 gap-[3px] overflow-hidden rounded-full bg-[var(--surface-3)]">
    <span className="rounded-full bg-[var(--action)]" style={{ width: `${share}%` }} />
    <span className="flex-1 rounded-full bg-[var(--text-muted)]" />
  </div>
  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
    <div className="chip"><div className="stat-label">Games left</div><div className="chip-value">9</div></div>
  </div>
</section>
```

## Section tabs and filters

```tsx
<nav className="tabs" aria-label="Player type">
  <Link href="/" className="tab" aria-current={active ? "page" : undefined}>Skaters</Link>
</nav>
<div className="tabs">
  {POSITIONS.map((p) => <button key={p} className="tab" aria-pressed={pos === p} onClick={() => setPos(p)}>{p}</button>)}
</div>
```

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

## Badges and notices

```tsx
<span className="badge badge-soft">Final</span>
<span className="badge badge-win">W</span>
<span className="badge badge-warn">DTD</span>
<span className="badge badge-live">IR</span>
<span className="badge badge-action">This week</span>
<div className="notice">Drop Matt Boldy to add Kirill Kaprizov?</div>
```

## Deltas

```tsx
<span className={`num text-sm font-semibold ${d >= 0 ? "text-win" : "text-loss"}`}>
  {d >= 0 ? "▲" : "▼"} {Math.abs(d).toFixed(1)}
</span>
```
