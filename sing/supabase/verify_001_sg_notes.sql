-- Read-only check after applying 001_sg_notes.sql.
select c.relname, c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'sg_notes') as policies,
       has_table_privilege('anon', 'public.sg_notes', 'select') as anon_can_read
from pg_class c where c.oid = 'public.sg_notes'::regclass;
select app, object_name from public.app_table_registry where object_name = 'sg_notes';
