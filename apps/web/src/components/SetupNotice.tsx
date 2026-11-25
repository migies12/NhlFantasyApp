export function SetupNotice() {
  return (
    <div className="rounded-lg border border-amber-400/50 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
      <p className="font-semibold">No database connected yet.</p>
      <p className="mt-1">
        Copy <code>.env.example</code> to <code>.env</code>, start Postgres with <code>docker compose up -d</code>, then run{" "}
        <code>pnpm db:migrate</code> and <code>pnpm ingest season</code>. See the README.
      </p>
    </div>
  );
}
