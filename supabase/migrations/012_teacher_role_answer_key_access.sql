drop policy if exists "school staff manage answer keys" on public.question_answer_keys;
create policy "school staff manage answer keys" on public.question_answer_keys for all to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]))
with check (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));
drop policy if exists "school staff read answer keys" on public.question_answer_keys;
create policy "school staff read answer keys" on public.question_answer_keys for select to authenticated
using (public.has_school_role(school_id,array['school_owner','school_admin','teacher','class_teacher','form_master']::public.membership_role[]));