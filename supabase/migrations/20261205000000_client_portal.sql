-- Client portal (client.eugeniedo.com).
-- Run once in Supabase → SQL Editor, before deploying the `client-portal` Edge Function.
-- Safe to re-run (IF NOT EXISTS / ON CONFLICT everywhere).
--
-- Every table has RLS on and NO policies: the browser can never read or write
-- them directly. Only the `client-portal` Edge Function (service role) does,
-- after checking a client's access code or Eugénie's admin login.

create extension if not exists pgcrypto;

-- One row per client. Every client already exists as a Contact in Bigin;
-- bigin_contact_id is where login notes are written.
create table if not exists public.portal_clients (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  first_name       text not null,
  last_name        text,
  email            text,
  lang             text not null default 'fr' check (lang in ('fr', 'en')),
  bigin_contact_id text,
  archived         boolean not null default false
);

-- Access codes. One active code per client (the partial unique index), valid 120 days.
-- Only an HMAC of the code is stored: Eugénie sees the code once, when it is generated.
create table if not exists public.portal_access_codes (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  client_id   uuid not null references public.portal_clients(id) on delete cascade,
  code_hash   text not null unique,
  code_hint   text not null,            -- last 4 characters, so Eugénie can tell codes apart
  expires_at  timestamptz not null,
  revoked_at  timestamptz
);
create unique index if not exists portal_access_codes_one_active
  on public.portal_access_codes (client_id) where revoked_at is null;

-- Documents shared with a client. Files live in the private `client-documents` bucket.
create table if not exists public.portal_documents (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  client_id     uuid not null references public.portal_clients(id) on delete cascade,
  title         text not null,
  kind          text not null default 'valuation' check (kind in ('valuation', 'other')),
  storage_path  text not null unique,
  file_name     text,
  content_type  text,
  size_bytes    bigint
);
create index if not exists portal_documents_client on public.portal_documents (client_id);

-- Browser sessions after a correct code (2 hours). Only a hash of the token is stored.
create table if not exists public.portal_sessions (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  token_hash  text not null unique,
  client_id   uuid not null references public.portal_clients(id) on delete cascade,
  code_id     uuid references public.portal_access_codes(id) on delete set null,
  expires_at  timestamptz not null,
  ip_hash     text
);

-- Permanent record of every login and document opened, with the result of the
-- Bigin note, the email to Eugénie and the RudderStack event.
create table if not exists public.portal_access_log (
  id                 bigint generated always as identity primary key,
  created_at         timestamptz not null default now(),
  client_id          uuid references public.portal_clients(id) on delete set null,
  session_id         uuid references public.portal_sessions(id) on delete set null,
  event              text not null check (event in ('login', 'document_open')),
  document_id        uuid references public.portal_documents(id) on delete set null,
  document_title     text,               -- copy, kept if the document is deleted later
  ip_hash            text,
  user_agent         text,
  notified           boolean not null default false,
  bigin_status       text,
  email_status       text,
  rudderstack_status text
);
create index if not exists portal_access_log_client on public.portal_access_log (client_id, created_at desc);

-- Wrong codes, for rate limiting (per IP, and overall).
create table if not exists public.portal_login_failures (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  ip_hash     text not null
);
create index if not exists portal_login_failures_recent on public.portal_login_failures (created_at desc);

-- Cached Zoho (Bigin) access token, so it is not refreshed on every login.
create table if not exists public.integration_tokens (
  name          text primary key,
  access_token  text not null,
  api_domain    text,
  expires_at    timestamptz not null
);

alter table public.portal_clients         enable row level security;
alter table public.portal_access_codes    enable row level security;
alter table public.portal_documents       enable row level security;
alter table public.portal_sessions        enable row level security;
alter table public.portal_access_log      enable row level security;
alter table public.portal_login_failures  enable row level security;
alter table public.integration_tokens     enable row level security;

revoke all on public.portal_clients, public.portal_access_codes, public.portal_documents,
  public.portal_sessions, public.portal_access_log, public.portal_login_failures,
  public.integration_tokens from anon, authenticated;

-- Private bucket for the files. No storage policies: files are only reached
-- through short-lived signed URLs made by the Edge Function.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-documents', 'client-documents', false, 52428800,  -- 50 MB
  array[
    'application/pdf',
    'image/jpeg', 'image/png', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
