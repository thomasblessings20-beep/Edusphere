-- EduSphere initial multi-tenant schema.
-- Apply only to a NEW, dedicated EduSphere Supabase project.
create extension if not exists pgcrypto;

create type public.school_level as enum ('nursery','primary','secondary');
create type public.membership_role as enum ('school_owner','school_admin','teacher','student','parent');
create type public.school_status as enum ('pending','active','suspended');
create type public.exam_status as enum ('draft','scheduled','live','submitted','marked','published');

create table public.schools (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 slug text not null unique,
 status public.school_status not null default 'pending',
 email text,
 phone text,
 logo_url text,
 created_at timestamptz not null default now()
);
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null,
 phone text,
 created_at timestamptz not null default now()
);
create table public.school_memberships (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 role public.membership_role not null,
 created_at timestamptz not null default now(),
 unique(school_id,user_id)
);
create table public.academic_years (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 name text not null,
 starts_on date,
 ends_on date,
 is_current boolean not null default false,
 unique(school_id,name)
);
create table public.classes (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 academic_year_id uuid references public.academic_years(id) on delete set null,
 name text not null,
 level public.school_level not null,
 created_at timestamptz not null default now(),
 unique(school_id,academic_year_id,name)
);
create table public.subjects (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 name text not null,
 code text,
 created_at timestamptz not null default now(),
 unique(school_id,name)
);
create table public.student_records (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete set null,
 class_id uuid references public.classes(id) on delete set null,
 admission_number text not null,
 date_of_birth date,
 guardian_name text,
 created_at timestamptz not null default now(),
 unique(school_id,admission_number)
);
create table public.lessons (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 class_id uuid references public.classes(id) on delete set null,
 subject_id uuid references public.subjects(id) on delete set null,
 teacher_id uuid references public.profiles(id) on delete set null,
 title text not null,
 body text,
 resource_url text,
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.assignments (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 class_id uuid references public.classes(id) on delete cascade,
 subject_id uuid references public.subjects(id) on delete set null,
 teacher_id uuid references public.profiles(id) on delete set null,
 title text not null,
 instructions text,
 due_at timestamptz,
 created_at timestamptz not null default now()
);
create table public.assignment_submissions (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 assignment_id uuid not null references public.assignments(id) on delete cascade,
 student_id uuid not null references public.profiles(id) on delete cascade,
 answer_text text,
 attachment_url text,
 score numeric(7,2),
 feedback text,
 submitted_at timestamptz not null default now(),
 unique(assignment_id,student_id)
);
create table public.question_banks (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 subject_id uuid references public.subjects(id) on delete set null,
 created_by uuid references public.profiles(id) on delete set null,
 title text not null,
 created_at timestamptz not null default now()
);
create table public.questions (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 bank_id uuid not null references public.question_banks(id) on delete cascade,
 question_text text not null,
 question_type text not null check(question_type in ('single_choice','multiple_choice','short_answer','essay')),
 options jsonb not null default '[]'::jsonb,
 answer_key jsonb,
 marks numeric(7,2) not null default 1 check(marks>=0),
 created_at timestamptz not null default now()
);
create table public.exams (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 class_id uuid references public.classes(id) on delete set null,
 subject_id uuid references public.subjects(id) on delete set null,
 title text not null,
 instructions text,
 starts_at timestamptz,
 duration_minutes integer not null check(duration_minutes>0),
 status public.exam_status not null default 'draft',
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create table public.exam_questions (
 exam_id uuid not null references public.exams(id) on delete cascade,
 question_id uuid not null references public.questions(id) on delete cascade,
 position integer not null,
 primary key(exam_id,question_id),
 unique(exam_id,position)
);
create table public.exam_attempts (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 exam_id uuid not null references public.exams(id) on delete cascade,
 student_id uuid not null references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(),
 submitted_at timestamptz,
 answers jsonb not null default '{}'::jsonb,
 objective_score numeric(7,2),
 total_score numeric(7,2),
 unique(exam_id,student_id)
);
create table public.attendance (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 class_id uuid references public.classes(id) on delete set null,
 student_id uuid not null references public.profiles(id) on delete cascade,
 attendance_date date not null,
 status text not null check(status in ('present','absent','late','excused')),
 recorded_by uuid references public.profiles(id) on delete set null,
 unique(school_id,student_id,attendance_date)
);
create table public.announcements (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete cascade,
 title text not null,
 body text not null,
 audience text not null default 'all',
 published_at timestamptz,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);

-- Security helpers. Membership is checked against the authenticated user.
create or replace function public.is_school_member(target_school uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.school_memberships m where m.school_id=target_school and m.user_id=auth.uid()) $$;
create or replace function public.has_school_role(target_school uuid, allowed public.membership_role[])
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.school_memberships m where m.school_id=target_school and m.user_id=auth.uid() and m.role=any(allowed)) $$;

alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.school_memberships enable row level security;
alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.student_records enable row level security;
alter table public.lessons enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.question_banks enable row level security;
alter table public.questions enable row level security;
alter table public.exams enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.attendance enable row level security;
alter table public.announcements enable row level security;

create policy "school members read their school" on public.schools for select using (public.is_school_member(id));
create policy "users read own profile" on public.profiles for select using (id=auth.uid() or exists(select 1 from public.school_memberships m where m.user_id=profiles.id and public.is_school_member(m.school_id)));
create policy "users update own profile" on public.profiles for update using (id=auth.uid()) with check(id=auth.uid());
create policy "members read memberships in their school" on public.school_memberships for select using (public.is_school_member(school_id));
create policy "school admins manage memberships" on public.school_memberships for all using(public.has_school_role(school_id,array['school_owner','school_admin']::public.membership_role[])) with check(public.has_school_role(school_id,array['school_owner','school_admin']::public.membership_role[]));

-- Tenant-scoped policies for all school-owned tables.
do $$
declare t text;
begin
 foreach t in array array['academic_years','classes','subjects','student_records','lessons','assignments','assignment_submissions','question_banks','questions','exams','exam_attempts','attendance','announcements'] loop
  execute format('create policy "tenant members select" on public.%I for select using (public.is_school_member(school_id))',t);
  execute format('create policy "tenant admins insert" on public.%I for insert with check (public.has_school_role(school_id,array[''school_owner'',''school_admin'']::public.membership_role[]))',t);
  execute format('create policy "tenant admins update" on public.%I for update using (public.has_school_role(school_id,array[''school_owner'',''school_admin'']::public.membership_role[])) with check (public.has_school_role(school_id,array[''school_owner'',''school_admin'']::public.membership_role[]))',t);
  execute format('create policy "tenant admins delete" on public.%I for delete using (public.has_school_role(school_id,array[''school_owner'',''school_admin'']::public.membership_role[]))',t);
 end loop;
end $$;
-- Cross-school child tables inherit access through their school_id policies.
create policy "exam questions visible to school members" on public.exam_questions for select using(exists(select 1 from public.exams e where e.id=exam_id and public.is_school_member(e.school_id)));
create policy "exam questions managed by school admins" on public.exam_questions for all using(exists(select 1 from public.exams e where e.id=exam_id and public.has_school_role(e.school_id,array['school_owner','school_admin']::public.membership_role[]))) with check(exists(select 1 from public.exams e where e.id=exam_id and public.has_school_role(e.school_id,array['school_owner','school_admin']::public.membership_role[])));

-- IMPORTANT: this is a starting schema, not a complete production authorization model.
-- Before launch, add role-specific teacher/student/parent policies, secure exam-attempt
-- submission RPCs, server-side school provisioning, storage bucket policies, indexes,
-- audit logging, and tests proving cross-tenant isolation. Do not expose answer_key to students.
