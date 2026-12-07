-- ============================================================
-- Migration: add provider_id to chat_sessions
-- ============================================================
-- Records the top-matched provider UUID from a find_provider
-- tool call so the client can show a "See Provider Location"
-- deep-link button directly in the chat UI.
--
-- Safe to run multiple times (IF NOT EXISTS guard).
-- ============================================================

alter table public.chat_sessions
  add column if not exists provider_id uuid
    references public.providers(id)
    on delete set null;

comment on column public.chat_sessions.provider_id is
  'UUID of the nearest provider matched by the AI during a find_provider tool call.';
