alter table public.profiles enable row level security;
alter table public.providers enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.provider_matches enable row level security;
alter table public.access_codes enable row level security;
alter table public.code_accesses enable row level security;
alter table public.visit_records enable row level security;
alter table public.prescribed_medications enable row level security;
alter table public.notifications enable row level security;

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

drop policy if exists "authenticated read own provider matches" on public.provider_matches;
create policy "authenticated read own provider matches"
on public.provider_matches
for select
to authenticated
using (auth.uid() = user_id);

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

drop policy if exists "patients read own visit records" on public.visit_records;
create policy "patients read own visit records"
on public.visit_records
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "patients read own prescribed medications" on public.prescribed_medications;
create policy "patients read own prescribed medications"
on public.prescribed_medications
for select
to authenticated
using (auth.uid() = user_id);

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
