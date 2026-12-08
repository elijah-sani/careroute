begin;

alter table public.chat_messages add column if not exists image_paths text[] not null default '{}';
alter table public.chat_messages add column if not exists actions jsonb not null default '{}';
alter table public.access_codes add column if not exists shared_summary text;
alter table public.access_codes add column if not exists redeemed_at timestamptz;

-- Patient media paths start with the owning session UUID, including legacy voice notes.
drop policy if exists "Allow authenticated uploads to private triage storage" on storage.objects;
drop policy if exists "Allow authenticated owners to read storage objects" on storage.objects;
create policy "Allow authenticated owners to read storage objects" on storage.objects for select to authenticated
using (bucket_id in ('voice-notes','symptom-images') and exists (
  select 1 from public.chat_sessions s where s.user_id = auth.uid() and s.id::text = split_part(name,'/',1)
));

-- Only server-authorized workflows may change verification, grants, or generated chat messages.
revoke insert, update, delete on public.providers, public.access_codes, public.chat_messages from anon, authenticated, public;
grant update (is_active, revoked_at) on public.access_codes to authenticated;
drop policy if exists "authenticated update own access codes" on public.access_codes;
create policy "authenticated update own access codes" on public.access_codes for update to authenticated
using (user_id = auth.uid() and revoked_at is null) with check (user_id = auth.uid() and not is_active);
drop policy if exists "patients delete own chat sessions" on public.chat_sessions;
create policy "patients delete own chat sessions" on public.chat_sessions for delete to authenticated using (user_id = auth.uid());

create or replace function public.save_intake_turn(patient uuid, session_key uuid, previous uuid, payload jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  latest uuid; owner_id uuid; patient_msg uuid; reply_id uuid;
  recorded timestamptz; category text := coalesce(payload->>'category','none');
begin
  insert into public.chat_sessions(id,user_id) values(session_key,patient) on conflict(id) do nothing;
  select user_id into strict owner_id from public.chat_sessions where id=session_key for update;
  if owner_id <> patient then raise insufficient_privilege; end if;
  select id into latest from public.chat_messages where session_id=session_key order by created_at desc,id desc limit 1;
  if latest is distinct from previous then raise serialization_failure; end if;
  recorded := clock_timestamp();
  insert into public.chat_messages(session_id,parent_message_id,role,content,audio_url,image_url,image_paths,duration,created_at)
  values(session_key,latest,'user',payload->>'message',payload->>'audio',payload->'photos'->>0,
    array(select jsonb_array_elements_text(payload->'photos')),nullif(payload->>'duration',''),recorded) returning id into patient_msg;
  insert into public.chat_messages(session_id,parent_message_id,role,content,safety_warning,safety_category,patient_safety_message,actions,created_at)
  values(session_key,patient_msg,'assistant',payload->>'content',category<>'none',category,
    case when category<>'none' then payload->>'content' end,
    jsonb_strip_nulls(jsonb_build_object('directory',payload->'directory','links',payload->'links','reminder',payload ? 'reminder')),
    recorded + interval '1 microsecond') returning id into reply_id;
  update public.chat_sessions set updated_at=clock_timestamp(),
    complaint_summary=coalesce(payload->>'summary',complaint_summary),
    suggested_service_tags=case when payload ? 'tags' then array(select jsonb_array_elements_text(payload->'tags')) else suggested_service_tags end,
    urgency_level=case when category<>'none' then 'emergency'::public.urgency_level else urgency_level end
    where id=session_key;
  if payload ? 'reminder' then
    insert into public.reminders(user_id,originating_message_id,reminder_text,time_schedule)
    values(patient,reply_id,payload->'reminder'->>'text',payload->'reminder'->>'schedule');
  end if;
  return reply_id;
end $$;
revoke all on function public.save_intake_turn(uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.save_intake_turn(uuid,uuid,uuid,jsonb) to service_role;

create or replace function public.issue_care_code(session_key uuid, facility uuid, summary text, token text)
returns uuid language plpgsql set search_path = '' as $$
declare owner_id uuid; grant_id uuid;
begin
  select user_id into strict owner_id from public.chat_sessions where id=session_key for update;
  if not exists(select 1 from public.providers where id=facility and is_verified) then raise no_data_found; end if;
  update public.access_codes set is_active=false, revoked_at=now()
    where session_id=session_key and provider_id=facility and is_active;
  insert into public.access_codes(user_id,session_id,provider_id,code,expires_at,shared_summary)
    values(owner_id,session_key,facility,token,now()+interval '1 hour',summary) returning id into grant_id;
  return grant_id;
end $$;

create or replace function public.redeem_care_code(actor uuid, token text)
returns uuid language plpgsql set search_path = '' as $$
declare grant_row public.access_codes%rowtype;
begin
  update public.access_codes c set is_active=false, redeemed_at=now()
  from public.providers p where c.code=token and c.provider_id=p.id and p.user_id=actor and p.is_verified
    and c.is_active and c.expires_at>now() and c.shared_summary is not null
    and exists(select 1 from public.chat_sessions s where s.id=c.session_id and s.user_id=c.user_id)
    returning c.* into strict grant_row;
  insert into public.code_accesses(access_code_id,provider_id) values(grant_row.id,grant_row.provider_id);
  insert into public.notifications(user_id,type,title,related_id)
    values(grant_row.user_id,'code_accessed','Your provider opened your shared summary',grant_row.id);
  return grant_row.id;
end $$;

create or replace function public.finish_care_visit(actor uuid, grant_id uuid, details jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare c public.access_codes%rowtype; visit_id uuid;
begin
  select a.* into strict c from public.access_codes a join public.providers p on p.id=a.provider_id
    where a.id=grant_id and p.user_id=actor and p.is_verified and a.redeemed_at is not null and a.revoked_at is null
    and a.expires_at>now() for update of a;
  select id into visit_id from public.visit_records where access_code_id=c.id limit 1;
  if found then return visit_id; end if;
  insert into public.visit_records(access_code_id,user_id,provider_id,session_id,assessment,diagnosis,treatment_given,follow_up_instructions,closed_at)
    values(c.id,c.user_id,c.provider_id,c.session_id,details->>'assessment',details->>'diagnosis',details->>'treatment',details->>'follow_up',now()) returning id into visit_id;
  if nullif(details->>'medication','') is not null then
    insert into public.prescribed_medications(visit_record_id,user_id,provider_id,medication_name,dosage,frequency)
      values(visit_id,c.user_id,c.provider_id,details->>'medication',details->>'dosage',details->>'frequency');
  end if;
  update public.chat_sessions set status='visited',provider_id=c.provider_id where id=c.session_id and user_id=c.user_id;
  insert into public.notifications(user_id,type,title,related_id) values(c.user_id,'visit_closed','Your visit record is ready',visit_id);
  return visit_id;
end $$;

revoke all on function public.issue_care_code(uuid,uuid,text,text), public.redeem_care_code(uuid,text), public.finish_care_visit(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.issue_care_code(uuid,uuid,text,text), public.redeem_care_code(uuid,text), public.finish_care_visit(uuid,uuid,jsonb) to service_role;
-- Auth owns email verification. Client-supplied metadata cannot approve a facility.
create or replace function public.create_care_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m->>'role' = 'provider' then
    insert into public.providers(user_id,name,category,services,address,latitude,longitude,phone,whatsapp,is_verified)
    values(new.id,left(m->>'provider_name',150),(m->>'category')::public.provider_category,
      array(select jsonb_array_elements_text(m->'services')),left(m->>'address',400),(m->>'latitude')::float8,(m->>'longitude')::float8,
      left(m->>'phone',50),left(m->>'whatsapp',50),false);
  else
    insert into public.profiles(id,full_name) values(new.id,left(m->>'full_name',150)) on conflict(id) do nothing;
  end if;
  return new;
end $$;
revoke all on function public.create_care_account() from public,anon,authenticated;
drop trigger if exists careroute_new_account on auth.users;
create trigger careroute_new_account after insert on auth.users for each row execute function public.create_care_account();
commit;
