-- Store the education divisions selected during school onboarding.
alter table public.schools
 add column if not exists education_levels text[] not null default array['primary','secondary']::text[];
alter table public.schools
 add constraint schools_education_levels_valid
 check (education_levels <@ array['nursery','primary','secondary']::text[])
 not valid;
alter table public.schools validate constraint schools_education_levels_valid;

-- SECURITY DEFINER helpers are used by authenticated RLS policies, not public callers.
revoke all on function public.is_school_member(uuid) from public, anon;
revoke all on function public.has_school_role(uuid, public.membership_role[]) from public, anon;
grant execute on function public.is_school_member(uuid) to authenticated;
grant execute on function public.has_school_role(uuid, public.membership_role[]) to authenticated;
