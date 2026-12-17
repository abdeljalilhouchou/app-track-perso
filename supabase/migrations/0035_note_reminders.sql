-- Notes: an optional reminder. At remind_at the 15-minute push job (/api/cron/push, already
-- scheduled with pg_cron) sends a notification to the person's devices, then sets reminded_at
-- so it is sent once. Setting or moving the reminder clears reminded_at.
-- Additive only: review and apply manually in the SQL editor.

begin;

alter table public.notes
  add column if not exists remind_at timestamptz,
  add column if not exists reminded_at timestamptz;

-- The job only reads the reminders still to send.
create index if not exists notes_remind_due_idx on public.notes (remind_at)
  where remind_at is not null and reminded_at is null;

commit;
