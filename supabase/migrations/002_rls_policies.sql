-- RESQ Row-Level Security Policies for Supabase / PostgreSQL

alter table public.profiles enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_assessments enable row level security;
alter table public.incident_updates enable row level security;
alter table public.resources enable row level security;
alter table public.response_teams enable row level security;
alter table public.volunteers enable row level security;
alter table public.resource_assignments enable row level security;
alter table public.shelters enable row level security;
alter table public.emergency_alerts enable row level security;
alter table public.activity_logs enable row level security;

create or replace function public.is_admin_or_dispatcher()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin', 'dispatcher')
  );
$$;

-- Profiles: users read/update own profile; admins read all
create policy "profiles_self_select" on public.profiles
  for select using (id = auth.uid() or public.is_admin_or_dispatcher());

create policy "profiles_self_update" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid() and role = 'citizen');

-- Incidents: public operational read (without private PII), authenticated/anonymous insert, admin update
create policy "incidents_public_select" on public.incidents
  for select using (true);

create policy "incidents_insert_citizen" on public.incidents
  for insert with check (reporter_id is null or reporter_id = auth.uid());

create policy "incidents_admin_update" on public.incidents
  for update using (public.is_admin_or_dispatcher());

-- Assessments & updates: public read, admin/service write
create policy "assessments_public_select" on public.incident_assessments
  for select using (true);

create policy "assessments_admin_insert" on public.incident_assessments
  for insert with check (public.is_admin_or_dispatcher());

create policy "updates_public_select" on public.incident_updates
  for select using (true);

create policy "updates_admin_insert" on public.incident_updates
  for insert with check (public.is_admin_or_dispatcher());

-- Operational directories: public read; admin write; volunteer phone protected by API projection
create policy "resources_public_select" on public.resources for select using (true);
create policy "resources_admin_write" on public.resources for all using (public.is_admin_or_dispatcher());

create policy "teams_public_select" on public.response_teams for select using (true);
create policy "teams_admin_write" on public.response_teams for all using (public.is_admin_or_dispatcher());

create policy "volunteers_public_select" on public.volunteers for select using (true);
create policy "volunteers_admin_write" on public.volunteers for all using (public.is_admin_or_dispatcher());

create policy "assignments_public_select" on public.resource_assignments for select using (true);
create policy "assignments_admin_write" on public.resource_assignments for all using (public.is_admin_or_dispatcher());

create policy "shelters_public_select" on public.shelters for select using (true);
create policy "shelters_admin_write" on public.shelters for all using (public.is_admin_or_dispatcher());

create policy "alerts_public_select" on public.emergency_alerts for select using (true);
create policy "alerts_admin_write" on public.emergency_alerts for all using (public.is_admin_or_dispatcher());

-- Activity logs: admin-only read & insert
create policy "activity_logs_admin_only" on public.activity_logs
  for all using (public.is_admin_or_dispatcher());
