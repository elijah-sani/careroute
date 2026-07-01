create extension if not exists pgcrypto;

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'provider_category'
  ) then
    create type provider_category as enum (
      'pharmacy',
      'clinic',
      'laboratory',
      'hospital'
    );
  end if;

  if not exists (
    select 1 from pg_type where typname = 'urgency_level'
  ) then
    create type urgency_level as enum (
      'low',
      'medium',
      'high',
      'emergency'
    );
  end if;

  if not exists (
    select 1 from pg_type where typname = 'chat_status'
  ) then
    create type chat_status as enum (
      'active',
      'matched',
      'visited',
      'closed'
    );
  end if;

  if not exists (
    select 1 from pg_type where typname = 'notification_type'
  ) then
    create type notification_type as enum (
      'code_accessed',
      'visit_closed',
      'code_expiring',
      'follow_up_due',
      'escalation'
    );
  end if;
end
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  blood_group text,
  allergies text[] not null default '{}',
  medications text[] not null default '{}',
  past_conditions text[] not null default '{}',
  emergency_contact_name text,
  emergency_contact_phone text,
  profile_complete boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  category provider_category not null,
  services text[] not null default '{}',
  address text not null,
  latitude double precision not null,
  longitude double precision not null,
  phone text,
  whatsapp text,
  opening_hours jsonb not null default '{}'::jsonb,
  is_open boolean not null default true,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  messages jsonb not null default '[]'::jsonb,
  complaint_summary text,
  urgency_level urgency_level not null default 'low',
  suggested_service_tags text[] not null default '{}',
  status chat_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provider_matches (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  distance_km double precision,
  matched_at timestamptz not null default now()
);

create table if not exists public.access_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.chat_sessions(id) on delete set null,
  provider_id uuid references public.providers(id) on delete set null,
  code text unique not null,
  expires_at timestamptz not null,
  is_active boolean not null default true,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.code_accesses (
  id uuid primary key default gen_random_uuid(),
  access_code_id uuid not null references public.access_codes(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  accessed_at timestamptz not null default now()
);

create table if not exists public.visit_records (
  id uuid primary key default gen_random_uuid(),
  access_code_id uuid references public.access_codes(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_id uuid references public.providers(id) on delete set null,
  session_id uuid references public.chat_sessions(id) on delete set null,
  assessment text,
  diagnosis text,
  treatment_given text,
  follow_up_instructions text,
  is_escalated boolean not null default false,
  escalation_reason text,
  escalation_type text,
  recorded_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists public.prescribed_medications (
  id uuid primary key default gen_random_uuid(),
  visit_record_id uuid not null references public.visit_records(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_id uuid references public.providers(id) on delete set null,
  medication_name text not null,
  dosage text,
  frequency text,
  duration text,
  notes text,
  prescribed_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type notification_type not null,
  title text not null,
  body text,
  is_read boolean not null default false,
  related_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists providers_category_idx
  on public.providers (category);

create index if not exists providers_services_gin_idx
  on public.providers using gin (services);

create index if not exists providers_latitude_idx
  on public.providers (latitude);

create index if not exists providers_longitude_idx
  on public.providers (longitude);

create index if not exists providers_lat_lng_idx
  on public.providers (latitude, longitude);

create index if not exists chat_sessions_user_id_idx
  on public.chat_sessions (user_id);

create index if not exists access_codes_code_idx
  on public.access_codes (code);

create index if not exists access_codes_user_id_idx
  on public.access_codes (user_id);

create index if not exists visit_records_user_id_idx
  on public.visit_records (user_id);

create index if not exists prescribed_medications_user_id_idx
  on public.prescribed_medications (user_id);

create index if not exists notifications_user_id_idx
  on public.notifications (user_id);

create or replace trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create or replace trigger set_providers_updated_at
before update on public.providers
for each row
execute function public.set_updated_at();

create or replace trigger set_chat_sessions_updated_at
before update on public.chat_sessions
for each row
execute function public.set_updated_at();
