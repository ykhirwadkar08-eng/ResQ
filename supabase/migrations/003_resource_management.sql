-- RESQ Admin Resource Management Module — Migration 003
-- Extends resources & resource_assignments, adds resource_status_history & resource_requirements,
-- and enforces unique active assignments per resource at the database level.

alter table public.resources
  add column if not exists name text,
  add column if not exists category text not null default 'Medical Resources',
  add column if not exists description text not null default '',
  add column if not exists quantity integer not null default 1 check (quantity > 0),
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now();

alter table public.resources drop constraint if exists resources_type_check;
alter table public.resources drop constraint if exists resources_status_check;
alter table public.resources
  add constraint resources_status_check
  check (status in ('Available', 'Reserved', 'Deployed', 'On Scene', 'Returning', 'Unavailable'));

alter table public.resource_assignments
  add column if not exists notes text not null default '',
  add column if not exists assigned_at timestamptz not null default now();

alter table public.resource_assignments drop constraint if exists resource_assignments_assignment_status_check;
alter table public.resource_assignments
  add constraint resource_assignments_assignment_status_check
  check (assignment_status in ('Reserved', 'Dispatched', 'Responding', 'On Scene', 'Returning', 'Released'));

create unique index if not exists idx_unique_active_resource_assignment
  on public.resource_assignments(resource_id)
  where resource_id is not null and assignment_status <> 'Released';

create table if not exists public.resource_status_history (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid references public.profiles(id) on delete set null,
  reason text not null default '',
  changed_at timestamptz not null default now()
);

create table if not exists public.resource_requirements (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  resource_category text not null,
  required_quantity integer not null check (required_quantity >= 0),
  assigned_quantity integer not null default 0 check (assigned_quantity >= 0),
  shortage_quantity integer not null default 0 check (shortage_quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (incident_id, resource_category)
);

create index if not exists idx_resource_history_resource on public.resource_status_history(resource_id, changed_at desc);
create index if not exists idx_resource_requirements_incident on public.resource_requirements(incident_id);

alter table public.resource_status_history enable row level security;
alter table public.resource_requirements enable row level security;

create policy "resource_history_admin_select" on public.resource_status_history
  for select using (public.is_admin_or_dispatcher());
create policy "resource_history_admin_insert" on public.resource_status_history
  for insert with check (public.is_admin_or_dispatcher());

create policy "resource_requirements_admin_all" on public.resource_requirements
  for all using (public.is_admin_or_dispatcher());
