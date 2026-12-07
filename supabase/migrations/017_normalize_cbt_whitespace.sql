create or replace function public.submit_student_exam(p_attempt_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_attempt public.exam_attempts%rowtype; v_exam public.exams%rowtype; v_student public.student_records%rowtype; v_objective numeric(7,2):=0; v_max numeric(7,2):=0; v_essay_max numeric(7,2):=0; v_end timestamptz;
begin
 if v_user is null then raise exception 'Please sign in first.'; end if;
 if jsonb_typeof(coalesce(p_answers,'{}'::jsonb)) <> 'object' then raise exception 'Answers must be submitted in the correct format.'; end if;
 select * into v_attempt from public.exam_attempts where id=p_attempt_id and student_id=v_user for update;
 if not found then raise exception 'Exam attempt not found.'; end if;
 if v_attempt.submitted_at is not null then raise exception 'This examination has already been submitted.'; end if;
 select * into v_exam from public.exams where id=v_attempt.exam_id;
 if not public.has_school_role(v_exam.school_id,array['student']::public.membership_role[]) then raise exception 'This student account or school is no longer active.'; end if;
 select * into v_student from public.student_records where school_id=v_exam.school_id and user_id=v_user and is_active=true limit 1;
 if not found then raise exception 'Your student record is inactive. Contact your school administrator.'; end if;
 if v_student.class_id is not null and not exists(select 1 from public.classes c where c.id=v_student.class_id and c.school_id=v_exam.school_id and c.is_active=true) then raise exception 'Your class is inactive. Contact your school administrator.'; end if;
 v_end:=least(v_attempt.started_at+make_interval(mins=>v_exam.duration_minutes),coalesce(v_exam.starts_at+make_interval(mins=>v_exam.duration_minutes),v_attempt.started_at+make_interval(mins=>v_exam.duration_minutes)));
 if now()>v_end+interval '1 minute' then raise exception 'The submission window has ended.'; end if;
 select coalesce(sum(q.marks),0) into v_max from public.exam_questions eq join public.questions q on q.id=eq.question_id where eq.exam_id=v_exam.id;
 select coalesce(sum(q.marks) filter(where q.question_type<>'essay' and regexp_replace(lower(trim(coalesce(k.answer_key->>'answer',''))),'[[:space:]]+','','g')=regexp_replace(lower(trim(coalesce(p_answers->>q.id::text,''))),'[[:space:]]+','','g')),0),
 coalesce(sum(q.marks) filter(where q.question_type='essay'),0) into v_objective,v_essay_max
 from public.exam_questions eq join public.questions q on q.id=eq.question_id left join public.question_answer_keys k on k.question_id=q.id where eq.exam_id=v_exam.id;
 update public.exam_attempts set answers=coalesce(p_answers,'{}'::jsonb),submitted_at=now(),objective_score=v_objective,total_score=v_objective,max_score=v_max where id=p_attempt_id;
 return jsonb_build_object('submitted',true,'pending_theory_marks',v_essay_max,'message','Your answers were submitted. Results will be available after marking and publication.');
end $$;
revoke all on function public.submit_student_exam(uuid,jsonb) from public,anon;
grant execute on function public.submit_student_exam(uuid,jsonb) to authenticated;