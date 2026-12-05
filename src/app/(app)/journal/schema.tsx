/** Shown instead of a Journal page while migration 0033 has not been run. */
export function EveningSchema({ title, text }: { title: string; text: string }) {
  return <div className="page-shell space-y-3">
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-evening-schema>{text}</p>
  </div>;
}
