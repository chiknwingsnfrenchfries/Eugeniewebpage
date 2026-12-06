-- Client portal: client details now come from Bigin (name, email, phone),
-- and the email button logs in automatically (portal_access_log.via).
-- Run in Supabase → SQL Editor BEFORE deploying the updated `client-portal` Edge Function.
-- Safe to re-run.

alter table public.portal_clients
  add column if not exists phone text,
  add column if not exists bigin_synced_at timestamptz;   -- last time the details were copied from Bigin

-- How a login happened: 'link' (the button in Eugénie's email, automatic login) or 'typed'.
alter table public.portal_access_log
  add column if not exists via text;

-- One portal client per Bigin contact.
-- If this fails with "could not create unique index", two portal clients are linked to the
-- same Bigin contact: archive or delete one (only test clients exist so far), then re-run.
create unique index if not exists portal_clients_bigin_contact_unique
  on public.portal_clients (bigin_contact_id) where bigin_contact_id is not null;

notify pgrst, 'reload schema';
