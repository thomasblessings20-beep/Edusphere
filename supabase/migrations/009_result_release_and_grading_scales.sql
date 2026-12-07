-- Students may only see exams relevant to their assigned class, and published results only.
drop policy if exists "tenant members select" on public.exams;
create policy "school staff view all exams" on public.exams for select to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
create policy "students view released class exams" on public.exams for select to authenticated
using (
 public.has_school_role(school_id,array['student']::public.membership_role[])
 and status in ('scheduled','live','published')
 and exists(select 1 from public.student_records sr where sr.school_id=exams.school_id and sr.user_id=auth.uid() and (exams.class_id is null or sr.class_id=exams.class_id))
);
drop policy if exists "tenant members select" on public.questions;
create policy "school staff view question bank" on public.questions for select to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
create policy "students view questions in active exams" on public.questions for select to authenticated
using (
 public.has_school_role(school_id,array['student']::public.membership_role[])
 and exists(select 1 from public.exam_questions eq join public.exams e on e.id=eq.exam_id
 join public.student_records sr on sr.school_id=e.school_id and sr.user_id=auth.uid()
 where eq.question_id=questions.id and e.school_id=questions.school_id
 and e.status in ('live','published') and (e.class_id is null or e.class_id=sr.class_id))
);
drop policy if exists "students view only own exam attempts" on public.exam_attempts;
create policy "students view own published exam results" on public.exam_attempts for select to authenticated
using (student_id=auth.uid() and public.has_school_role(school_id,array['student']::public.membership_role[])
 and exists(select 1 from public.exams e where e.id=exam_attempts.exam_id and e.status='published'));
create table if not exists public.school_grading_scales (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 grade text not null,
 minimum_percentage numeric(5,2) not null check(minimum_percentage>=0 and minimum_percentage<=100),
 maximum_percentage numeric(5,2) not null check(maximum_percentage>=minimum_percentage and maximum_percentage<=100),
 remark text not null,
 created_at timestamptz not null default now(),
 unique(school_id,grade)
);
alter table public.school_grading_scales enable row level security;
drop policy if exists "school members read grading scales" on public.school_grading_scales;
create policy "school members read grading scales" on public.school_grading_scales for select to authenticated using(public.is_school_member(school_id));
drop policy if exists "school admins manage grading scales" on public.school_grading_scales;
create policy "school admins manage grading scales" on public.school_grading_scales for all to authenticated using(public.has_school_role(school_id,array['school_owner','school_admin']::public.membership_role[])) with check(public.has_school_role(school_id,array['school_owner','school_admin']::public.membership_role[]));
