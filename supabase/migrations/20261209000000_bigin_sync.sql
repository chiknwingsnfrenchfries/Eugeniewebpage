-- Website forms → Bigin sync (Edge Function sync-to-bigin).
-- Run in Supabase → SQL Editor, once. Safe to re-run.
-- Run it BEFORE the quiz change that sends `matches` (the quiz has no fallback).
--
-- What it does:
--   1. leads + newsletter: Bigin status columns. leads: `matches` (top 5 quiz results).
--   2. Existing rows are marked 'skipped' so old leads are not sent to Bigin.
--      To send one anyway: update leads set bigin_status = null, bigin_attempts = 0 where id = …;
--      the retry job picks it up within 10 minutes if it is less than 3 days old.
--   3. Visitors can't write the bigin_* columns (reset on insert).
--   4. On every insert, a trigger calls sync-to-bigin (pg_net). It never blocks or
--      fails an insert: if the call can't be made, the retry job sends the row later.
--   5. pg_cron calls sync-to-bigin every 10 minutes to retry rows that are not synced.
--
-- Needs two Vault secrets (see README "Website forms → Bigin"):
--   bigin_sync_url     https://<project-ref>.supabase.co/functions/v1/sync-to-bigin
--   bigin_sync_secret  same value as the Edge Function secret BIGIN_SYNC_SECRET

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ── 1. Columns ─────────────────────────────────────────────────────────────

alter table public.leads
  add column if not exists created_at         timestamptz not null default now(),
  add column if not exists matches            jsonb,
  add column if not exists bigin_status       text,      -- pending | synced | skipped | failed
  add column if not exists bigin_contact_id   text,
  add column if not exists bigin_inquiry_ids  text[],
  add column if not exists bigin_error        text,
  add column if not exists bigin_attempts     int not null default 0,
  add column if not exists bigin_attempted_at timestamptz,
  add column if not exists bigin_synced_at    timestamptz;

alter table public.newsletter
  add column if not exists bigin_status       text,
  add column if not exists bigin_contact_id   text,
  add column if not exists bigin_inquiry_ids  text[],
  add column if not exists bigin_error        text,
  add column if not exists bigin_attempts     int not null default 0,
  add column if not exists bigin_attempted_at timestamptz,
  add column if not exists bigin_synced_at    timestamptz;

-- ── 2. Old rows are not synced ─────────────────────────────────────────────
-- Only rows that were never touched (first run of this file).

update public.leads set bigin_status = 'skipped', bigin_error = 'before Bigin sync'
  where bigin_status is null and bigin_attempts = 0;
update public.newsletter set bigin_status = 'skipped', bigin_error = 'before Bigin sync'
  where bigin_status is null and bigin_attempts = 0;

-- ── 3. Visitors can't set the bigin_* columns ──────────────────────────────

create or replace function public.bigin_reset_columns() returns trigger
language plpgsql as $$
begin
  new.bigin_status := null;
  new.bigin_contact_id := null;
  new.bigin_inquiry_ids := null;
  new.bigin_error := null;
  new.bigin_attempts := 0;
  new.bigin_attempted_at := null;
  new.bigin_synced_at := null;
  return new;
end $$;

drop trigger if exists bigin_reset_columns on public.leads;
create trigger bigin_reset_columns before insert on public.leads
  for each row execute function public.bigin_reset_columns();
drop trigger if exists bigin_reset_columns on public.newsletter;
create trigger bigin_reset_columns before insert on public.newsletter
  for each row execute function public.bigin_reset_columns();

-- ── 4. Call sync-to-bigin ──────────────────────────────────────────────────

create or replace function public.bigin_sync_call(payload jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'bigin_sync_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'bigin_sync_secret';
  if v_url is null or v_secret is null then
    raise warning 'bigin_sync_call: Vault secrets bigin_sync_url / bigin_sync_secret are missing';
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_secret),
    timeout_milliseconds := 10000
  );
exception when others then
  -- Never fail the insert: the retry job will send the row.
  raise warning 'bigin_sync_call failed: %', sqlerrm;
end $$;

create or replace function public.bigin_on_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.bigin_sync_call(jsonb_build_object(
    'type', 'INSERT', 'table', tg_table_name, 'id', new.id::text));
  return null;
exception when others then
  raise warning 'bigin_on_insert failed: %', sqlerrm;
  return null;
end $$;

drop trigger if exists on_lead_insert_bigin on public.leads;
create trigger on_lead_insert_bigin after insert on public.leads
  for each row execute function public.bigin_on_insert();
drop trigger if exists on_newsletter_insert_bigin on public.newsletter;
create trigger on_newsletter_insert_bigin after insert on public.newsletter
  for each row execute function public.bigin_on_insert();

-- ── Used by the Edge Function (service role only) ──────────────────────────

-- Takes a row for one sync attempt: counts the attempt and marks it 'pending'.
-- Returns the row, or null if it is already synced/skipped, out of attempts,
-- or being synced right now (a 'pending' attempt less than 15 minutes old).
create or replace function public.bigin_claim(p_table text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb;
begin
  if p_table not in ('leads', 'newsletter') then
    raise exception 'bigin_claim: unknown table %', p_table;
  end if;
  execute format($q$
    update public.%I t
       set bigin_status = 'pending',
           bigin_attempts = coalesce(t.bigin_attempts, 0) + 1,
           bigin_attempted_at = now()
     where t.id::text = $1
       and coalesce(t.bigin_status, '') not in ('synced', 'skipped')
       and coalesce(t.bigin_attempts, 0) < 5
       and (t.bigin_status is distinct from 'pending'
            or t.bigin_attempted_at < now() - interval '15 minutes')
    returning to_jsonb(t.*)
  $q$, p_table) into v_row using p_id;
  return v_row;
end $$;

-- Rows the retry job should send again: not synced, fewer than 5 attempts,
-- less than 3 days old, and at least 2 minutes old (the insert trigger goes first).
create or replace function public.bigin_retry_candidates() returns table (tbl text, id text)
language sql security definer set search_path = public as $$
  select 'leads', l.id::text from public.leads l
   where (l.bigin_status is null or l.bigin_status = 'failed'
          or (l.bigin_status = 'pending' and l.bigin_attempted_at < now() - interval '15 minutes'))
     and coalesce(l.bigin_attempts, 0) < 5
     and l.created_at > now() - interval '3 days'
     and l.created_at < now() - interval '2 minutes'
  union all
  select 'newsletter', n.id::text from public.newsletter n
   where (n.bigin_status is null or n.bigin_status = 'failed'
          or (n.bigin_status = 'pending' and n.bigin_attempted_at < now() - interval '15 minutes'))
     and coalesce(n.bigin_attempts, 0) < 5
     and n.created_at > now() - interval '3 days'
     and n.created_at < now() - interval '2 minutes'
  limit 20
$$;

revoke all on function public.bigin_sync_call(jsonb)       from public, anon, authenticated;
revoke all on function public.bigin_claim(text, text)      from public, anon, authenticated;
revoke all on function public.bigin_retry_candidates()     from public, anon, authenticated;
revoke all on function public.bigin_on_insert()            from public, anon, authenticated;
grant execute on function public.bigin_claim(text, text)  to service_role;
grant execute on function public.bigin_retry_candidates() to service_role;

-- ── 5. Retry every 10 minutes ──────────────────────────────────────────────

do $$ begin
  if exists (select 1 from cron.job where jobname = 'bigin-sync-retry') then
    perform cron.unschedule('bigin-sync-retry');
  end if;
end $$;
select cron.schedule('bigin-sync-retry', '*/10 * * * *',
  $$ select public.bigin_sync_call('{"retry": true}'::jsonb) $$);

notify pgrst, 'reload schema';
