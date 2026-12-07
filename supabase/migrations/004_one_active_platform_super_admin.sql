create unique index if not exists platform_developers_one_active_idx
on public.platform_developers (is_active)
where is_active = true;
