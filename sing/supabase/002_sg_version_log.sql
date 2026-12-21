-- Athena's Sing Along: version log in the Family project (prefix sg_).
-- Anyone may read the log (it is reference text about the app, no family data).
-- Only the family sign-in may add or change a row. Safe to re-run.

create table if not exists public.sg_version_log (
  version text primary key,
  build text not null default '',
  tint text not null default '',
  what_changed text not null default '',
  logged_at timestamptz not null default now()
);

alter table public.sg_version_log enable row level security;
grant select on public.sg_version_log to anon, authenticated;
grant insert, update on public.sg_version_log to authenticated;

drop policy if exists "Anyone can read sg_version_log" on public.sg_version_log;
create policy "Anyone can read sg_version_log" on public.sg_version_log for select to anon, authenticated using (true);
drop policy if exists "Family can add sg_version_log" on public.sg_version_log;
create policy "Family can add sg_version_log" on public.sg_version_log for insert to authenticated with check (true);
drop policy if exists "Family can update sg_version_log" on public.sg_version_log;
create policy "Family can update sg_version_log" on public.sg_version_log for update to authenticated using (true) with check (true);

insert into public.app_table_registry (app, object_name, object_type, access, description, repo)
values ('sing-along', 'sg_version_log', 'table', 'owner',
        'Athena''s Sing Along (03 Projects/Athena''s Sing Along): version log, written from the page when the family signs in', 'ShimmyCane/Index')
on conflict (app, object_name) do nothing;
