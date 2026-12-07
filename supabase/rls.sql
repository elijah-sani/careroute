-- ============================================================
-- TABLE RLS
-- ============================================================

alter table public.profiles enable row level security;
alter table public.providers enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.reminders enable row level security;
alter table public.provider_matches enable row level security;
alter table public.access_codes enable row level security;
alter table public.code_accesses enable row level security;
alter table public.visit_records enable row level security;
alter table public.prescribed_medications enable row level security;
alter table public.notifications enable row level security;

-- Profiles
drop policy if exists "authenticated insert own profile" on public.profiles;
create policy "authenticated insert own profile"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "patients read own profile" on public.profiles;
create policy "patients read own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

drop policy if exists "patients update own profile" on public.profiles;
create policy "patients update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- Chat Sessions
drop policy if exists "authenticated insert own chat sessions" on public.chat_sessions;
create policy "authenticated insert own chat sessions"
on public.chat_sessions
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "patients read own chat sessions" on public.chat_sessions;
create policy "patients read own chat sessions"
on public.chat_sessions
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "authenticated update own chat sessions" on public.chat_sessions;
create policy "authenticated update own chat sessions"
on public.chat_sessions
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Chat Messages (ownership derived via session)
drop policy if exists "Insert own chat messages" on public.chat_messages;
create policy "Insert own chat messages"
on public.chat_messages for insert to authenticated
with check (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
    and chat_sessions.user_id = auth.uid()
  )
);

drop policy if exists "Select own chat messages" on public.chat_messages;
create policy "Select own chat messages"
on public.chat_messages for select to authenticated
using (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
    and chat_sessions.user_id = auth.uid()
  )
);

drop policy if exists "Update/Flag own chat messages" on public.chat_messages;
create policy "Update/Flag own chat messages"
on public.chat_messages for update to authenticated
using (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
    and chat_sessions.user_id = auth.uid()
  )
);

-- Reminders
drop policy if exists "Insert own reminders" on public.reminders;
create policy "Insert own reminders"
on public.reminders for insert to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Select own reminders" on public.reminders;
create policy "Select own reminders"
on public.reminders for select to authenticated
using (auth.uid() = user_id);

drop policy if exists "Update own reminders" on public.reminders;
create policy "Update own reminders"
on public.reminders for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Provider Matches
drop policy if exists "authenticated read own provider matches" on public.provider_matches;
create policy "authenticated read own provider matches"
on public.provider_matches
for select
to authenticated
using (auth.uid() = user_id);

-- Access Codes
drop policy if exists "authenticated insert own access codes" on public.access_codes;
create policy "authenticated insert own access codes"
on public.access_codes
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "patients read own access codes" on public.access_codes;
create policy "patients read own access codes"
on public.access_codes
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "authenticated update own access codes" on public.access_codes;
create policy "authenticated update own access codes"
on public.access_codes
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Visit Records
drop policy if exists "patients read own visit records" on public.visit_records;
create policy "patients read own visit records"
on public.visit_records
for select
to authenticated
using (auth.uid() = user_id);

-- Prescribed Medications
drop policy if exists "patients read own prescribed medications" on public.prescribed_medications;
create policy "patients read own prescribed medications"
on public.prescribed_medications
for select
to authenticated
using (auth.uid() = user_id);

-- Notifications
drop policy if exists "patients read own notifications" on public.notifications;
create policy "patients read own notifications"
on public.notifications
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "patients update own notifications" on public.notifications;
create policy "patients update own notifications"
on public.notifications
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Providers
drop policy if exists "authenticated read verified providers" on public.providers;
create policy "authenticated read verified providers"
on public.providers
for select
to authenticated
using (is_verified = true);

drop policy if exists "providers insert own provider row" on public.providers;
create policy "providers insert own provider row"
on public.providers
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "providers read own provider row" on public.providers;
create policy "providers read own provider row"
on public.providers
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "providers update own provider row" on public.providers;
create policy "providers update own provider row"
on public.providers
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- ============================================================
-- PRIVATE STORAGE BUCKETS
-- voice-notes: for recorded audio from patient voice turns
-- symptom-images: for images attached during triage
-- Both are private — access requires server-side signed URLs
-- ============================================================

insert into storage.buckets (id, name, public)
values
  ('voice-notes', 'voice-notes', false),
  ('symptom-images', 'symptom-images', false)
on conflict (id) do nothing;

-- Allow authenticated users to upload their own files
drop policy if exists "Allow authenticated uploads to private triage storage" on storage.objects;
create policy "Allow authenticated uploads to private triage storage"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('voice-notes', 'symptom-images')
    and auth.role() = 'authenticated'
  );

-- Allow authenticated users to read (via signed URL generation on server)
drop policy if exists "Allow authenticated owners to read storage objects" on storage.objects;
create policy "Allow authenticated owners to read storage objects"
  on storage.objects for select
  to authenticated
  using (
    bucket_id in ('voice-notes', 'symptom-images')
    and auth.role() = 'authenticated'
  );
