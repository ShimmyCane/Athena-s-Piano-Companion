-- Rolled-back test for 001_sg_notes.sql. Leaves nothing behind.
begin;
\echo test: table exists and RLS is on
select relrowsecurity from pg_class where oid = 'public.sg_notes'::regclass;
insert into public.sg_notes (id, text) values ('test-1', 'test note');
select count(*) as rows_after_insert from public.sg_notes where id = 'test-1';
update public.sg_notes set status = 'done' where id = 'test-1';
select status from public.sg_notes where id = 'test-1';
rollback;
