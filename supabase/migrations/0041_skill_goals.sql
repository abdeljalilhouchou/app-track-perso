-- Calisthenics skills: one goal per step (seconds or repetitions, as the skill is measured).
-- Empty means the goals the app proposes. A step is mastered when its goal was reached on three
-- different days (src/lib/calisthenics/skills.ts).
-- Also renames the steps of the proposed Handstand to plain French, only where they were left as
-- proposed. No result is changed.
-- Run before deploying the app version that uses it. Review and apply manually, after 0040.

begin;

alter table public.calisthenics_skills
  add column if not exists step_goals int[] not null default '{}'
  check (cardinality(step_goals) <= 30 and 1 <= all (step_goals) and 7200 >= all (step_goals));

update public.calisthenics_skills
set progression_steps = array['Tenue contre le mur', 'Tenue contrôlée contre le mur', 'Essais sans mur', 'Tenue sans mur']
where skill_key = 'handstand'
  and progression_steps = array['Wall hold', 'Wall handstand contrôlé', 'Freestanding attempts', 'Freestanding hold'];

commit;
