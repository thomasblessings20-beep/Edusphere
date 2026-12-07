-- EduSphere security hardening migration.
-- Keep correct answers out of the question table so student-facing question
-- reads can never expose the answer key through a broad SELECT policy.
create table if not exists public.question_answer_keys (
 question_id uuid primary key references public.questions(id) on delete cascade,
 school_id uuid not null references public.schools(id) on delete cascade,
 answer_key jsonb not null,
 updated_at timestamptz not null default now()
);
insert into public.question_answer_keys(question_id,school_id,answer_key)
select id,school_id,answer_key from public.questions where answer_key is not null
on conflict(question_id) do update set answer_key=excluded.answer_key,school_id=excluded.school_id;
alter table public.questions drop column if exists answer_key;
alter table public.question_answer_keys enable row level security;
create policy "school staff read answer keys" on public.question_answer_keys for select
using(public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
create policy "school staff manage answer keys" on public.question_answer_keys for all
using(public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]))
with check(public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
