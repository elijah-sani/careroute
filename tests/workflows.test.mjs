import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

test("patient intake, scoped handoff, provider record and row isolation", async () => {
  const db = new PGlite();
  await db.exec(`create schema auth; create schema storage;
create role anon; create role authenticated; create role service_role bypassrls;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.actor',true),'')::uuid $$;
create function auth.role() returns text language sql as $$select current_user::text$$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(id uuid default gen_random_uuid(), name text,bucket_id text);
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to authenticated;
alter default privileges in schema public grant all on tables to authenticated,service_role;
grant select on storage.objects to authenticated;`);
  for (const path of [
    "supabase/schema.sql",
    "supabase/rls.sql",
    "supabase/migrations/20261208_care_workflows.sql",
  ])
    await db.exec(
      readFileSync(path, "utf8").replace(
        "create extension if not exists pgcrypto;",
        "",
      ),
    );
  const id = () => crypto.randomUUID();
  const patient = id(),
    other = id(),
    actor = id(),
    session = id();
  await db.query("insert into auth.users values ($1,$2),($3,$4),($5,$6)", [
    patient,
    {},
    other,
    {},
    actor,
    {
      role: "provider",
      provider_name: "Fixture clinic",
      category: "clinic",
      address: "Test",
      latitude: 1,
      longitude: 2,
      services: [],
    },
  ]);
  assert.equal(
    (await db.query("select is_verified from providers")).rows[0].is_verified,
    false,
  );
  const facility = (
    await db.query("update providers set is_verified=true returning id")
  ).rows[0].id;
  const payload = {
    message: "Synthetic intake",
    content: "Synthetic response",
    photos: [],
    summary: "Patient summary",
    reminder: { text: "Synthetic reminder", schedule: "tomorrow" },
  };
  const save = (prev) =>
    db.query("select save_intake_turn($1,$2,$3,$4) id", [
      patient,
      session,
      prev,
      payload,
    ]);
  const first = (await save(null)).rows[0].id;
  await assert.rejects(save(null), (e) => e.code === "40001");
  await save(first);
  assert.equal(
    (await db.query("select count(*) n from chat_messages")).rows[0].n,
    4,
  );
  const issue = (token) =>
    db.query("select issue_care_code($1,$2,$3,$4) id", [
      session,
      facility,
      "Reviewed patient wording",
      token,
    ]);
  const grant = (await issue("CR-1111111111111111")).rows[0].id;
  const redeem = (who, token) =>
    db.query("select redeem_care_code($1,$2) id", [who, token]);
  await assert.rejects(redeem(other, "CR-1111111111111111"));
  assert.equal((await redeem(actor, "CR-1111111111111111")).rows[0].id, grant);
  await assert.rejects(redeem(actor, "CR-1111111111111111"));
  const finish = () =>
    db.query("select finish_care_visit($1,$2,$3) id", [
      actor,
      grant,
      {
        assessment: "Fixture assessment",
        medication: "Fixture label",
        frequency: "Fixture instructions",
      },
    ]);
  const visit = (await finish()).rows[0].id;
  assert.equal((await finish()).rows[0].id, visit);
  assert.equal(
    (await db.query("select count(*) n from prescribed_medications")).rows[0].n,
    1,
  );
  const revoked = (await issue("CR-2222222222222222")).rows[0].id;
  await db.query(
    "update access_codes set revoked_at=now(),is_active=false where id=$1",
    [revoked],
  );
  await assert.rejects(redeem(actor, "CR-2222222222222222"));
  await db.query(
    "insert into storage.objects(name,bucket_id) values ($1,'voice-notes')",
    [session + "/sample"],
  );
  await db.exec("set role authenticated");
  await db.query("select set_config('test.actor',$1,false)", [other]);
  assert.equal((await db.query("select * from visit_records")).rows.length, 0);
  assert.equal(
    (await db.query("select * from storage.objects")).rows.length,
    0,
  );
  await db.query("select set_config('test.actor',$1,false)", [patient]);
  assert.equal((await db.query("select * from visit_records")).rows.length, 1);
  assert.equal(
    (await db.query("select * from storage.objects")).rows.length,
    1,
  );
  assert.equal((await db.query("select * from notifications")).rows.length, 2);
  await db.close();
});
