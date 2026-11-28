export function SetupNotice() {
  return (
    <div className="notice notice-warn">
      <p className="font-semibold">No database connected yet.</p>
      <p className="mt-1">
        Copy <code>.env.example</code> to <code>.env</code>, start Postgres with <code>docker compose up -d</code>, then run{" "}
        <code>pnpm db:migrate</code> and <code>pnpm ingest season</code>. See the README.
      </p>
    </div>
  );
}
