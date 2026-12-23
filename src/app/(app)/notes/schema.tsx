/** Shown instead of a Notes page while migration 0032 has not been run, or when the notes cannot be decrypted. */
export function NotesSchema({ title, text }: { title: string; text: string }) {
  return <div className="page-shell space-y-3">
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-notes-schema>{text}</p>
  </div>;
}
