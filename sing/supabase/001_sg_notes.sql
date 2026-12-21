-- Athena's Sing Along: notes for improvement in the Family project (prefix sg_).
-- Family sign-in only; anon has no access. Same pattern as rs_notes and zhbh_notes.
-- Safe to re-run.

create table if not exists public.sg_notes (
  id text primary key,
  text text not null,
  page text not null default '',
  item text not null default '',
  label text not null default '',
  version text not null default '',
  status text not null default 'open' check (status in ('open', 'done', 'archived')),
  noted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.sg_notes enable row level security;
revoke all on public.sg_notes from anon;
grant select, insert, update on public.sg_notes to authenticated;

drop policy if exists "Family can add sg_notes" on public.sg_notes;
create policy "Family can add sg_notes" on public.sg_notes for insert to authenticated with check (true);
drop policy if exists "Family can read sg_notes" on public.sg_notes;
create policy "Family can read sg_notes" on public.sg_notes for select to authenticated using (true);
drop policy if exists "Family can update sg_notes status" on public.sg_notes;
create policy "Family can update sg_notes status" on public.sg_notes for update to authenticated using (true) with check (true);

insert into public.app_table_registry (app, object_name, object_type, access, description, repo)
values ('sing-along', 'sg_notes', 'table', 'owner',
        'Athena''s Sing Along (03 Projects/Athena''s Sing Along): notes for improvement', 'ShimmyCane/Index')
on conflict (app, object_name) do nothing;
