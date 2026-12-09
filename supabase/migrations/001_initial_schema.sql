-- RESQ Dual-Interface Emergency Response Platform — Initial PostgreSQL / Supabase Schema
-- Covers all 11 core operational tables, relationships, and indexes.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  phone text,
  role text not null default 'citizen' check (role in ('citizen', 'admin', 'dispatcher')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  incident_code text unique not null,
  reporter_id uuid references public.profiles(id) on delete set null,
  reporter_session_id text,
  category text not null check (category in ('Fire', 'Flood', 'Medical', 'Accident', 'Other')),
  title text not null,
  description text not null default '',
  citizen_severity text check (citizen_severity in ('Low', 'Medium', 'High', 'Critical')),
  admin_verified_severity text check (admin_verified_severity in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  injuries_count integer not null default 0 check (injuries_count >= 0),
  affected_count integer not null default 0 check (affected_count >= 0),
  trapped_count integer not null default 0 check (trapped_count >= 0),
  nearby_infrastructure text not null default '',
  location_name text not null,
  lat double precision not null,
  lng double precision not null,
  photo_url text,
  status text not null default 'REPORTED' check (
    status in ('REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'DISPATCHED', 'RESPONDING', 'RESOLVED', 'REJECTED')
  ),
  admin_notes text not null default '',
  rejection_reason text,
  verified_by uuid references public.profiles(id) on delete set null,
  dedupe_hash text,
  payload_hash text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.incident_assessments (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  threat_level text not null check (threat_level in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  threat_score integer not null check (threat_score >= 0 and threat_score <= 100),
  confidence numeric(4, 2) not null check (confidence >= 0 and confidence <= 1),
  incident_category text not null,
  risk_factors jsonb not null default '[]'::jsonb,
  reasoning text not null,
  missing_info jsonb not null default '[]'::jsonb,
  recommended_actions jsonb not null default '[]'::jsonb,
  requires_human_review boolean not null default true,
  model_source text not null default 'deterministic-rules',
  is_fallback boolean not null default false,
  payload_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.incident_updates (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  status text not null,
  note text not null default '',
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text not null default 'system',
  created_at timestamptz not null default now()
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  unit_code text unique not null,
  type text not null check (type in ('Ambulance', 'Fire Truck', 'Rescue Squad', 'Medical Supply', 'Police Unit')),
  station_name text not null,
  status text not null default 'Available' check (status in ('Available', 'Deployed', 'On Scene', 'Unavailable')),
  lat double precision not null,
  lng double precision not null,
  contact text,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.response_teams (
  id uuid primary key default gen_random_uuid(),
  team_code text unique not null,
  name text not null,
  specialty text not null,
  lead_name text not null,
  member_count integer not null default 4 check (member_count > 0),
  status text not null default 'Available' check (status in ('Available', 'Assigned', 'Responding', 'Off Duty')),
  lat double precision not null,
  lng double precision not null,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  skills jsonb not null default '[]'::jsonb,
  certifications jsonb not null default '[]'::jsonb,
  availability text not null default 'Available' check (availability in ('Available', 'Assigned', 'Unavailable')),
  approx_location text not null,
  lat double precision not null,
  lng double precision not null,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.resource_assignments (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  resource_id uuid references public.resources(id) on delete set null,
  team_id uuid references public.response_teams(id) on delete set null,
  volunteer_id uuid references public.volunteers(id) on delete set null,
  assigned_by uuid references public.profiles(id) on delete set null,
  assignment_status text not null default 'Dispatched' check (assignment_status in ('Dispatched', 'Responding', 'On Scene', 'Released')),
  distance_km numeric(8, 2),
  eta_minutes integer,
  created_at timestamptz not null default now(),
  released_at timestamptz
);

create table if not exists public.shelters (
  id uuid primary key default gen_random_uuid(),
  shelter_code text unique not null,
  name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  total_capacity integer not null check (total_capacity >= 0),
  current_occupancy integer not null default 0 check (current_occupancy >= 0),
  facilities jsonb not null default '[]'::jsonb,
  contact text not null,
  availability_status text not null default 'open' check (availability_status in ('open', 'full', 'unsafe', 'unavailable')),
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  severity text not null check (severity in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  alert_type text not null default 'announcement',
  target_area text not null,
  center_lat double precision not null,
  center_lng double precision not null,
  radius_km numeric(6, 2) not null default 5,
  channels jsonb not null default '["in_app"]'::jsonb,
  delivery_status jsonb not null default '{}'::jsonb,
  incident_id uuid references public.incidents(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_incidents_status_created on public.incidents(status, created_at desc);
create index if not exists idx_incidents_reporter on public.incidents(reporter_id);
create index if not exists idx_incidents_dedupe on public.incidents(dedupe_hash, created_at desc);
create index if not exists idx_assessments_incident on public.incident_assessments(incident_id, created_at desc);
create index if not exists idx_updates_incident on public.incident_updates(incident_id, created_at asc);
create index if not exists idx_assignments_incident on public.resource_assignments(incident_id, created_at desc);
create index if not exists idx_alerts_created on public.emergency_alerts(created_at desc);
create index if not exists idx_activity_created on public.activity_logs(created_at desc);
