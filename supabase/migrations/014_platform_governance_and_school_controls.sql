-- EduSphere platform governance, school profile details and reversible account controls.
alter table public.schools
 add column if not exists address text,
 add column if not exists city text,
 add column if not exists state text,
 add column if not exists country text not null default 'Nigeria',
 add column if not exists registration_number text,
 add column if not exists school_type text,
 add column if not exists contact_person text,
 add column if not exists website text,
 add column if not exists approved_at timestamptz,
 add column if not exists approved_by uuid references auth.users(id);

alter table public.classes add column if not exists is_active boolean not null default true;
alter table public.school_memberships add column if not exists is_active boolean not null default true;
alter table public.student_records add column if not exists is_active boolean not null default true;

create table if not exists public.platform_developers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null unique,
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.platform_developers enable row level security;
revoke all on public.platform_developers from anon, authenticated;

create table if not exists public.school_audit_logs (
 id uuid primary key default gen_random_uuid(),
 school_id uuid references public.schools(id) on delete set null,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.school_audit_logs enable row level security;
revoke all on public.school_audit_logs from anon, authenticated;

create or replace function public.is_school_member(target_school uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(
  select 1 from public.school_memberships m
  join public.schools s on s.id=m.school_id
  where m.school_id=target_school and m.user_id=auth.uid()
   and m.is_active=true and s.status<>'suspended'
 )
$$;
create or replace function public.has_school_role(target_school uuid, allowed public.membership_role[])
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(
  select 1 from public.school_memberships m
  join public.schools s on s.id=m.school_id
  where m.school_id=target_school and m.user_id=auth.uid()
   and m.is_active=true and s.status<>'suspended' and m.role=any(allowed)
 )
$$;
revoke all on function public.is_school_member(uuid) from public,anon;
revoke all on function public.has_school_role(uuid,public.membership_role[]) from public,anon;
grant execute on function public.is_school_member(uuid) to authenticated;
grant execute on function public.has_school_role(uuid,public.membership_role[]) to authenticated;

drop policy if exists "platform developer read own role" on public.platform_developers;
create policy "platform developer read own role" on public.platform_developers for select to authenticated using(user_id=auth.uid() and is_active=true);
grant select on public.platform_developers to authenticated;

-- School owners can read their own application even before approval; suspended school access is denied.
drop policy if exists "school members read their school" on public.schools;
create policy "school members read their school" on public.schools for select to authenticated
using (exists(select 1 from public.school_memberships m where m.school_id=schools.id and m.user_id=auth.uid() and m.is_active=true));

-- Only school admins can manage active flags through the normal school dashboard.
