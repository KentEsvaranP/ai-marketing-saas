-- =====================================================================
-- MarketPilot AI: core schema (Layer 3) with Row Level Security (Layer 8)
-- Multi-tenant: every business row belongs to an organization (workspace).
-- Rule: RLS is enabled on EVERY table. No policy = no access.
-- =====================================================================

create extension if not exists vector;
create extension if not exists pgcrypto;

-- ---------- Tenancy ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  -- Plan lives in the DATABASE, never in the request body (Layer 4).
  plan text not null default 'free' check (plan in ('free','pro','agency')),
  razorpay_customer_id text,
  razorpay_subscription_id text,
  plan_renews_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.org_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.org_members (user_id);

-- Helper functions used by policies. SECURITY DEFINER avoids recursive RLS on org_members.
create or replace function public.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members where org_id = p_org and user_id = auth.uid());
$$;

create or replace function public.has_org_role(p_org uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members
                 where org_id = p_org and user_id = auth.uid() and role = any(p_roles));
$$;

-- New sign-up => profile + personal workspace + owner membership.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  insert into organizations (name)
  values (coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)) || '''s workspace')
  returning id into v_org;
  insert into org_members (org_id, user_id, role) values (v_org, new.id, 'owner');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Brand & knowledge (RAG) ----------
create table public.brand_profiles (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  brand_name text,
  website text,
  industry text,
  target_audience text,
  voice text,                       -- e.g. "warm, expert, no jargon"
  value_props text[] default '{}',
  banned_phrases text[] default '{}',
  required_disclaimers text[] default '{}',
  updated_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  storage_path text,                -- file lives in Storage; DB keeps only the path (Layer 3)
  mime_type text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on public.documents (org_id);

create table public.doc_chunks (
  id bigserial primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  content text not null,
  embedding vector(1024)            -- voyage-3 family dimension
);
create index on public.doc_chunks (org_id);
create index on public.doc_chunks using hnsw (embedding vector_cosine_ops);

-- RAG search ALWAYS filtered by tenant (Layer 8).
create or replace function public.match_doc_chunks(p_org uuid, p_query vector(1024), p_limit int default 5)
returns table (id bigint, document_id uuid, content text, similarity float)
language sql stable security invoker set search_path = public as $$
  select c.id, c.document_id, c.content, 1 - (c.embedding <=> p_query) as similarity
  from doc_chunks c
  where c.org_id = p_org
  order by c.embedding <=> p_query
  limit least(p_limit, 20);
$$;

-- ---------- Agent runs & observability ----------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  name text not null,
  goal text not null,
  status text not null default 'planning'
    check (status in ('planning','running','awaiting_approval','completed','failed')),
  plan jsonb,
  created_at timestamptz not null default now()
);
create index on public.campaigns (org_id, created_at desc);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  campaign_id uuid references public.campaigns(id) on delete set null,
  agent_id text not null,
  status text not null default 'queued'
    check (status in ('queued','running','awaiting_approval','completed','failed')),
  input jsonb not null,
  output text,
  error text,
  model text,
  prompt_version text,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  cost_inr numeric(12,4) not null default 0,
  request_id text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.agent_runs (org_id, created_at desc);
create index on public.agent_runs (campaign_id);

create table public.run_events (
  id bigserial primary key,
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  type text not null check (type in ('status','text','tool_call','tool_result','approval','error','usage')),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.run_events (run_id, id);

-- Human-in-the-loop for risky actions (Layer 8: confirm sending, publishing, spending).
create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  tool text not null,
  args jsonb not null,
  summary text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','executed','failed')),
  requested_by uuid not null references auth.users(id),
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  result jsonb,
  created_at timestamptz not null default now()
);
create index on public.approvals (org_id, status);

-- Token & cost ledger per call (Layers 3, 9, 12).
create table public.usage_events (
  id bigserial primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id),
  run_id uuid references public.agent_runs(id) on delete set null,
  agent_id text,
  model text not null,
  tokens_in int not null,
  tokens_out int not null,
  cost_inr numeric(12,4) not null default 0,
  latency_ms int,
  created_at timestamptz not null default now()
);
create index on public.usage_events (org_id, created_at desc);

create or replace function public.org_tokens_today(p_org uuid)
returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(sum(tokens_in + tokens_out), 0)
  from usage_events
  where org_id = p_org and created_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
$$;

-- ---------- Marketing objects ----------
create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  kind text not null check (kind in ('blog','landing_page','ad_copy','social_post','email','other')),
  channel text,
  title text,
  body text not null,
  status text not null default 'draft'
    check (status in ('draft','in_review','approved','scheduled','published','rejected')),
  compliance_score int,
  compliance_report jsonb,
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.content_items (org_id, created_at desc);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  company text not null,
  domain text,
  contact_name text,
  contact_title text,
  business_email text,
  source text,
  -- Lawful basis for processing (DPDP Act 2023 / GDPR). Required.
  consent_basis text not null check (consent_basis in ('consent','legitimate_interest','public_business_data')),
  fit_score int check (fit_score between 0 and 100),
  status text not null default 'new' check (status in ('new','qualified','disqualified','contacted','converted')),
  notes text,
  created_at timestamptz not null default now()
);
create index on public.leads (org_id, fit_score desc);

-- ---------- Integrations (customer credentials) ----------
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null check (provider in
    ('google','google_ads','meta_ads','hubspot','resend','wordpress','n8n','tavily','apollo','voyage')),
  config jsonb not null default '{}',   -- non-secret ids: property id, ad account id, site url...
  secret_ciphertext text,               -- AES-256-GCM, decrypted only in server code
  connected_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider)
);

-- ---------- Billing webhook idempotency ----------
create table public.webhook_events (
  id text primary key,
  provider text not null,
  received_at timestamptz not null default now()
);

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table public.profiles        enable row level security;
alter table public.organizations   enable row level security;
alter table public.org_members     enable row level security;
alter table public.brand_profiles  enable row level security;
alter table public.documents       enable row level security;
alter table public.doc_chunks      enable row level security;
alter table public.campaigns       enable row level security;
alter table public.agent_runs      enable row level security;
alter table public.run_events      enable row level security;
alter table public.approvals       enable row level security;
alter table public.usage_events    enable row level security;
alter table public.content_items   enable row level security;
alter table public.leads           enable row level security;
alter table public.integrations    enable row level security;
alter table public.webhook_events  enable row level security; -- no policies: service role only

-- profiles: own row
create policy "own profile read"   on public.profiles for select using (id = auth.uid());
create policy "own profile update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- organizations: members read; plan is changed ONLY by the billing webhook (service role)
create policy "members read org" on public.organizations for select using (public.is_org_member(id));
create policy "owners rename org" on public.organizations for update
  using (public.has_org_role(id, array['owner'])) with check (public.has_org_role(id, array['owner']));
-- Column-level guard: authenticated users can only update the name.
revoke update on public.organizations from authenticated;
grant update (name) on public.organizations to authenticated;

-- org_members
create policy "members see team" on public.org_members for select using (public.is_org_member(org_id));
create policy "admins manage team" on public.org_members for all
  using (public.has_org_role(org_id, array['owner','admin']))
  with check (public.has_org_role(org_id, array['owner','admin']));

-- brand_profiles
create policy "members read brand" on public.brand_profiles for select using (public.is_org_member(org_id));
create policy "admins write brand" on public.brand_profiles for all
  using (public.has_org_role(org_id, array['owner','admin']))
  with check (public.has_org_role(org_id, array['owner','admin']));

-- documents / chunks
create policy "members read docs" on public.documents for select using (public.is_org_member(org_id));
create policy "members add docs" on public.documents for insert
  with check (public.is_org_member(org_id) and created_by = auth.uid());
create policy "admins delete docs" on public.documents for delete using (public.has_org_role(org_id, array['owner','admin']));
create policy "members read chunks" on public.doc_chunks for select using (public.is_org_member(org_id));

-- campaigns
create policy "members read campaigns" on public.campaigns for select using (public.is_org_member(org_id));
create policy "members create campaigns" on public.campaigns for insert
  with check (public.is_org_member(org_id) and created_by = auth.uid());

-- agent runs & events: read-only for members; written by the server runner
create policy "members read runs"   on public.agent_runs for select using (public.is_org_member(org_id));
create policy "members read events" on public.run_events for select using (public.is_org_member(org_id));

-- approvals: members read; decisions go through the API (which re-checks role)
create policy "members read approvals" on public.approvals for select using (public.is_org_member(org_id));

-- usage
create policy "members read usage" on public.usage_events for select using (public.is_org_member(org_id));

-- content & leads: full CRUD for members of the org
create policy "members crud content" on public.content_items for all
  using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
create policy "members crud leads" on public.leads for all
  using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));

-- integrations: members may SEE which providers are connected, never the secret column
create policy "members read integrations" on public.integrations for select using (public.is_org_member(org_id));
revoke all on public.integrations from anon, authenticated;
grant select (id, org_id, provider, config, created_at, updated_at) on public.integrations to authenticated;

-- Usage totals are read by the server (service role) only.
revoke execute on function public.org_tokens_today(uuid) from public, anon, authenticated;

-- Realtime: stream run progress to the browser (RLS still applies)
alter publication supabase_realtime add table public.run_events;
alter publication supabase_realtime add table public.approvals;
