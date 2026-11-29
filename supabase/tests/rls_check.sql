-- Layer 8 audit: run in the SQL editor after every migration.
-- 1) Every public table must have RLS enabled. Expect ZERO rows.
select schemaname, tablename
from pg_tables
where schemaname = 'public' and rowsecurity = false;

-- 2) Tables with RLS on but no policies (service-role only by design). Expect only webhook_events.
select t.tablename
from pg_tables t
left join pg_policies p on p.schemaname = t.schemaname and p.tablename = t.tablename
where t.schemaname = 'public'
group by t.tablename
having count(p.policyname) = 0;

-- 3) Cross-tenant probe: impersonate user A and try to read org B's runs. Expect 0.
-- set local role authenticated;
-- set local request.jwt.claims = '{"sub":"<user-a-uuid>","role":"authenticated"}';
-- select count(*) from agent_runs where org_id = '<org-b-uuid>';
-- select secret_ciphertext from integrations;  -- must ERROR: permission denied
