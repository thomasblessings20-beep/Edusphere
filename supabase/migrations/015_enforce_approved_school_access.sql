-- Restrict school workspaces until approval and respect class/student deactivation.
create or replace function public.is_school_member(target_school uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from public.school_memberships m join public.schools s on s.id=m.school_id
 where m.school_id=target_school and m.user_id=auth.uid() and m.is_active=true and s.status='active')
$$;
create or replace function public.has_school_role(target_school uuid, allowed public.membership_role[])
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from public.school_memberships m join public.schools s on s.id=m.school_id
 where m.school_id=target_school and m.user_id=auth.uid() and m.is_active=true and s.status='active' and m.role=any(allowed))
$$;
revoke all on function public.is_school_member(uuid) from public,anon;
revoke all on function public.has_school_role(uuid,public.membership_role[]) from public,anon;
grant execute on function public.is_school_member(uuid) to authenticated;
grant execute on function public.has_school_role(uuid,public.membership_role[]) to authenticated;

drop policy if exists "members read memberships in their school" on public.school_memberships;
create policy "members read memberships in their school" on public.school_memberships for select to authenticated
using (user_id=auth.uid() or public.is_school_member(school_id));

create or replace function public.start_student_exam(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_exam public.exams%rowtype; v_student public.student_records%rowtype; v_attempt public.exam_attempts%rowtype; v_questions jsonb; v_end timestamptz;
begin
 if v_user is null then raise exception 'Please sign in first.'; end if;
 select * into v_exam from public.exams where id=p_exam_id;
 if not found then raise exception 'Examination not found.'; end if;
 if not public.has_school_role(v_exam.school_id,array['student']::public.membership_role[]) then raise exception 'This account is not an active student in an approved school.'; end if;
 select * into v_student from public.student_records where school_id=v_exam.school_id and user_id=v_user and is_active=true and (v_exam.class_id is null or class_id=v_exam.class_id) limit 1;
 if not found then raise exception 'Your student profile is inactive or not linked to this examination class.'; end if;
 if v_student.class_id is not null and not exists(select 1 from public.classes c where c.id=v_student.class_id and c.school_id=v_exam.school_id and c.is_active=true) then raise exception 'Your class is currently inactive. Contact your school administrator.'; end if;
 if v_exam.status <> 'live' then raise exception 'This examination is not currently open.'; end if;
 if v_exam.starts_at is not null and now() < v_exam.starts_at then raise exception 'This examination has not started yet.'; end if;
 if v_exam.starts_at is not null and now() > v_exam.starts_at + make_interval(mins=>v_exam.duration_minutes) then raise exception 'The examination time has ended.'; end if;
 select * into v_attempt from public.exam_attempts where exam_id=p_exam_id and student_id=v_user;
 if found and v_attempt.submitted_at is not null then raise exception 'You have already submitted this examination.'; end if;
 if not found then insert into public.exam_attempts(school_id,exam_id,student_id) values(v_exam.school_id,p_exam_id,v_user) returning * into v_attempt; end if;
 v_end:=least(v_attempt.started_at+make_interval(mins=>v_exam.duration_minutes),coalesce(v_exam.starts_at+make_interval(mins=>v_exam.duration_minutes),v_attempt.started_at+make_interval(mins=>v_exam.duration_minutes)));
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'question_text',q.question_text,'question_type',q.question_type,'options',q.options,'marks',q.marks,'position',eq.position) order by eq.position),'[]'::jsonb)
 into v_questions from public.exam_questions eq join public.questions q on q.id=eq.question_id where eq.exam_id=p_exam_id;
 if jsonb_array_length(v_questions)=0 then raise exception 'This examination has no questions yet.'; end if;
 return jsonb_build_object('attempt_id',v_attempt.id,'title',v_exam.title,'instructions',v_exam.instructions,'starts_at',v_exam.starts_at,'ends_at',v_end,'duration_minutes',v_exam.duration_minutes,'started_at',v_attempt.started_at,'answers',v_attempt.answers,'questions',v_questions);
end $$;
revoke all on function public.start_student_exam(uuid) from public,anon;
grant execute on function public.start_student_exam(uuid) to authenticated;
