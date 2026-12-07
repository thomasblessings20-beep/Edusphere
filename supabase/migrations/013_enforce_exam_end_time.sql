create or replace function public.start_student_exam(p_exam_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_exam public.exams%rowtype; v_student public.student_records%rowtype; v_attempt public.exam_attempts%rowtype; v_questions jsonb; v_end timestamptz;
begin
 if v_user is null then raise exception 'Please sign in first.'; end if;
 select * into v_exam from public.exams where id=p_exam_id;
 if not found then raise exception 'Examination not found.'; end if;
 if not public.has_school_role(v_exam.school_id,array['student']::public.membership_role[]) then raise exception 'This account is not registered as a student in this school.'; end if;
 select * into v_student from public.student_records where school_id=v_exam.school_id and user_id=v_user and (v_exam.class_id is null or class_id=v_exam.class_id) limit 1;
 if not found then raise exception 'Your student profile is not linked to this examination class. Contact your school administrator.'; end if;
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
create or replace function public.submit_student_exam(p_attempt_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user uuid:=auth.uid(); v_attempt public.exam_attempts%rowtype; v_exam public.exams%rowtype; v_objective numeric(7,2):=0; v_max numeric(7,2):=0; v_essay_max numeric(7,2):=0; v_end timestamptz;
begin
 if v_user is null then raise exception 'Please sign in first.'; end if;
 if jsonb_typeof(coalesce(p_answers,'{}'::jsonb)) <> 'object' then raise exception 'Answers must be submitted in the correct format.'; end if;
 select * into v_attempt from public.exam_attempts where id=p_attempt_id and student_id=v_user for update;
 if not found then raise exception 'Exam attempt not found.'; end if;
 if v_attempt.submitted_at is not null then raise exception 'This examination has already been submitted.'; end if;
 select * into v_exam from public.exams where id=v_attempt.exam_id;
 v_end:=least(v_attempt.started_at+make_interval(mins=>v_exam.duration_minutes),coalesce(v_exam.starts_at+make_interval(mins=>v_exam.duration_minutes),v_attempt.started_at+make_interval(mins=>v_exam.duration_minutes)));
 if now()>v_end+interval '1 minute' then raise exception 'The submission window has ended.'; end if;
 select coalesce(sum(q.marks),0) into v_max from public.exam_questions eq join public.questions q on q.id=eq.question_id where eq.exam_id=v_exam.id;
 select coalesce(sum(q.marks) filter(where q.question_type<>'essay' and regexp_replace(lower(trim(coalesce(k.answer_key->>'answer',''))),'\\s+','','g')=regexp_replace(lower(trim(coalesce(p_answers->>q.id::text,''))),'\\s+','','g')),0),
 coalesce(sum(q.marks) filter(where q.question_type='essay'),0) into v_objective,v_essay_max
 from public.exam_questions eq join public.questions q on q.id=eq.question_id left join public.question_answer_keys k on k.question_id=q.id where eq.exam_id=v_exam.id;
 update public.exam_attempts set answers=coalesce(p_answers,'{}'::jsonb),submitted_at=now(),objective_score=v_objective,total_score=v_objective,max_score=v_max where id=p_attempt_id;
 return jsonb_build_object('submitted',true,'pending_theory_marks',v_essay_max,'message','Your answers were submitted. Results will be available after marking and publication.');
end $$;
revoke all on function public.start_student_exam(uuid) from public,anon;
revoke all on function public.submit_student_exam(uuid,jsonb) from public,anon;
grant execute on function public.start_student_exam(uuid) to authenticated;
grant execute on function public.submit_student_exam(uuid,jsonb) to authenticated;