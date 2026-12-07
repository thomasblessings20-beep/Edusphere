-- Exam authoring, staff access and secure result compilation for EduSphere.
create policy "teachers manage question banks" on public.question_banks for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
create policy "teachers manage questions" on public.questions for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
create policy "teachers manage exams" on public.exams for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
create policy "teachers manage exam questions" on public.exam_questions for all to authenticated
using (exists(select 1 from public.exams e where e.id=exam_id and public.has_school_role(e.school_id,array['school_owner','school_admin','teacher']::public.membership_role[])))
with check (exists(select 1 from public.exams e where e.id=exam_id and public.has_school_role(e.school_id,array['school_owner','school_admin','teacher']::public.membership_role[])));
drop policy if exists "tenant members select" on public.exam_attempts;
drop policy if exists "tenant admins insert" on public.exam_attempts;
drop policy if exists "tenant admins update" on public.exam_attempts;
drop policy if exists "tenant admins delete" on public.exam_attempts;
create policy "staff review school exam attempts" on public.exam_attempts for select to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
create policy "students view only own exam attempts" on public.exam_attempts for select to authenticated
using (student_id=(select auth.uid()) and public.has_school_role(school_id,array['student']::public.membership_role[]));
create policy "students start own exam attempts" on public.exam_attempts for insert to authenticated
with check (student_id=(select auth.uid()) and public.has_school_role(school_id,array['student']::public.membership_role[]));
create policy "students submit own unsubmitted attempts" on public.exam_attempts for update to authenticated
using (student_id=(select auth.uid()) and submitted_at is null and public.has_school_role(school_id,array['student']::public.membership_role[]))
with check (student_id=(select auth.uid()) and public.has_school_role(school_id,array['student']::public.membership_role[]));
create policy "staff compile exam scores" on public.exam_attempts for update to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher']::public.membership_role[]));
grant select,insert,update,delete on public.question_banks,public.questions,public.exams,public.exam_questions,public.exam_attempts,public.question_answer_keys to authenticated;
