-- Unsubscribe list (email compliance). Checked before every send.
create table public.email_suppressions (
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (org_id, email)
);
alter table public.email_suppressions enable row level security;
create policy "members read suppressions" on public.email_suppressions for select using (public.is_org_member(org_id));
-- Inserts come from the public unsubscribe endpoint via the service role only.
