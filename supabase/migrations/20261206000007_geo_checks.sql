-- GEO / AI search visibility history: one row per (engine, question) answer.
create table public.geo_checks (
  id bigserial primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  engine text not null check (engine in ('claude','openai','gemini','perplexity')),
  question text not null,
  brand_mentioned boolean not null,
  brand_rank int,
  competitors_mentioned text[] not null default '{}',
  cited_domains text[] not null default '{}',
  answer_excerpt text,
  created_at timestamptz not null default now()
);
create index on public.geo_checks (org_id, created_at desc);
create index on public.geo_checks (run_id);

alter table public.geo_checks enable row level security;
create policy "members read geo checks" on public.geo_checks
  for select using (public.is_org_member(org_id));
-- Rows are written by the server (service role) only.

grant select on public.geo_checks to authenticated;
grant all on public.geo_checks to service_role;
grant usage, select on sequence public.geo_checks_id_seq to service_role;
