-- Grant school staff roles the examination authoring and compilation access.
drop policy if exists "teachers manage question banks" on public.question_banks;
create policy "school staff manage question banks" on public.question_banks for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
drop policy if exists "teachers manage questions" on public.questions;
create policy "school staff manage questions" on public.questions for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
drop policy if exists "teachers manage exams" on public.exams;
create policy "school staff manage exams" on public.exams for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
drop policy if exists "teachers manage exam questions" on public.exam_questions;
create policy "school staff manage exam questions" on public.exam_questions for all to authenticated
using (exists(select 1 from public.exams e where e.id=exam_id and public.has_school_role(e.school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[])))
with check (exists(select 1 from public.exams e where e.id=exam_id and public.has_school_role(e.school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[])));
drop policy if exists "staff review school exam attempts" on public.exam_attempts;
create policy "staff review school exam attempts" on public.exam_attempts for select to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
drop policy if exists "staff compile exam scores" on public.exam_attempts;
create policy "staff compile exam scores" on public.exam_attempts for update to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));