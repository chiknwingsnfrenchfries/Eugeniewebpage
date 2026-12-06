// client-portal
// Supabase Edge Function behind client.eugeniedo.com.
//
// Client side (no account: a code Eugénie gives the client):
//   login     {code}                  → checks the code, opens a 2-hour session, logs it
//   documents {token}                 → the client's documents (used when the page reloads)
//   open      {token, document_id}    → short-lived link to the file, logs it
//   logout    {token}
//   confirm   {token}                 → a person is on the page: send the notifications of a link login
//
// Every login and every document opened is:
//   1. saved in portal_access_log (the permanent record),
//   2. written as a Note on the client's Bigin contact,
//   3. emailed to Eugénie,
//   4. sent to RudderStack as a server-side event (analytics only).
// 2–4 run after the response is sent, so a slow Bigin never slows the client down.
// A document opened again in the same session is logged but not re-notified.
//
// Admin side (Eugénie, logged in with Supabase Auth on admin.eugeniedo.com):
//   admin_* actions, see ADMIN ACTIONS below.
//
// Deploy: `supabase functions deploy client-portal --no-verify-jwt`, or paste this file into
// Supabase → Edge Functions → client-portal and turn OFF "Enforce JWT verification"
// (the function does its own checks). Secrets: see README "Client portal".

import { createClient } from 'jsr:@supabase/supabase-js@2';

// ── CONFIG ──────────────────────────────────────────────────────────────────

const env = (k: string, d = '') => Deno.env.get(k) ?? d;

const SUPABASE_URL      = env('SUPABASE_URL');
const SERVICE_ROLE_KEY  = env('SUPABASE_SERVICE_ROLE_KEY');
const CODE_PEPPER       = env('PORTAL_CODE_PEPPER');           // long random string, never changes
const ADMIN_EMAILS      = env('PORTAL_ADMIN_EMAILS', 'contact@eugeniedo.com')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

const RESEND_API_KEY    = env('RESEND_API_KEY');
const FROM_ADDRESS      = 'allo@mail.eugeniedo.com';
const FROM_NAME         = 'Portail client – Eugénie Do';
const NOTIFY_EMAIL      = env('PORTAL_NOTIFY_EMAIL', 'contact@eugeniedo.com');

// Zoho / Bigin. Self Client in https://api-console.zoho.com (use the console of your data
// center). Scopes: ZohoBigin.modules.contacts.READ,ZohoBigin.modules.notes.CREATE
const ZOHO_CLIENT_ID     = env('ZOHO_CLIENT_ID');
const ZOHO_CLIENT_SECRET = env('ZOHO_CLIENT_SECRET');
const ZOHO_REFRESH_TOKEN = env('ZOHO_REFRESH_TOKEN');
const ZOHO_ACCOUNTS_URL  = env('ZOHO_ACCOUNTS_URL', 'https://accounts.zoho.com'); // .ca / .eu … per data center

const RUDDERSTACK_WRITE_KEY = env('RUDDERSTACK_WRITE_KEY');
const RUDDERSTACK_DATAPLANE = env('RUDDERSTACK_DATAPLANE_URL', 'https://eugeniedosbtny.dataplane.rudderstack.com');

const BUCKET            = 'client-documents';
const CODE_DAYS         = 120;
const SESSION_HOURS     = 2;
const FILE_LINK_SECONDS = 120;
const MAX_FAILS_PER_IP  = 5;     // per 15 minutes
const MAX_FAILS_GLOBAL  = 200;   // per 15 minutes, all IPs together
const TIME_ZONE         = 'America/Toronto';
// No I, L, O, 0, 1: nothing that reads two ways.
const CODE_ALPHABET     = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const ALLOWED_ORIGINS = [
  /^https:\/\/client\.eugeniedo\.com$/,
  /^https:\/\/admin\.eugeniedo\.com$/,
  /^https:\/\/([a-z0-9-]+\.)?(client|admin)-eugeniedo\.pages\.dev$/,
  /^http:\/\/localhost(:\d+)?$/,
];

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// ── SMALL HELPERS ───────────────────────────────────────────────────────────

class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string) { super(message ?? code); }
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const ok = ALLOWED_ORIGINS.some((re) => re.test(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'https://client.eugeniedo.com',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const enc = new TextEncoder();

async function hmac(value: string): Promise<string> {
  if (!CODE_PEPPER || CODE_PEPPER.length < 24) throw new HttpError(500, 'not_configured', 'PORTAL_CODE_PEPPER missing');
  const key = await crypto.subtle.importKey('raw', enc.encode(CODE_PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// 12 characters from a 31-letter alphabet (~59 bits), shown as XXXX-XXXX-XXXX.
function newCode(): string {
  const out: string[] = [];
  const max = 256 - (256 % CODE_ALPHABET.length);   // rejection sampling: no bias
  while (out.length < 12) {
    for (const b of crypto.getRandomValues(new Uint8Array(24))) {
      if (b < max && out.length < 12) out.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
    }
  }
  const s = out.join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

function normalizeCode(raw: unknown): string {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
}

function clientIp(req: Request): string {
  return req.headers.get('cf-connecting-ip')
    ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? req.headers.get('x-real-ip')
    ?? 'unknown';
}

function str(v: unknown, max = 300): string {
  return String(v ?? '').trim().slice(0, max);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtDate(d: Date): string {
  return d.toLocaleString('fr-CA', { timeZone: TIME_ZONE, dateStyle: 'long', timeStyle: 'short' });
}

function fullName(c: { first_name?: string | null; last_name?: string | null }): string {
  return [c.first_name, c.last_name].filter(Boolean).join(' ');
}

const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

function background(p: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p);
  else p.catch((e) => console.error(e));
}

// ── BIGIN (ZOHO) ────────────────────────────────────────────────────────────

const biginConfigured = () => !!(ZOHO_CLIENT_ID && ZOHO_CLIENT_SECRET && ZOHO_REFRESH_TOKEN);

async function zohoToken(): Promise<{ token: string; api: string }> {
  const { data: cached } = await db.from('integration_tokens').select('*').eq('name', 'zoho').maybeSingle();
  if (cached && new Date(cached.expires_at).getTime() > Date.now() + 120_000) {
    return { token: cached.access_token, api: cached.api_domain };
  }
  const body = new URLSearchParams({
    refresh_token: ZOHO_REFRESH_TOKEN, client_id: ZOHO_CLIENT_ID,
    client_secret: ZOHO_CLIENT_SECRET, grant_type: 'refresh_token',
  });
  const res = await fetch(`${ZOHO_ACCOUNTS_URL}/oauth/v2/token`, { method: 'POST', body });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.access_token) throw new Error(`Zoho token: ${res.status} ${JSON.stringify(out).slice(0, 200)}`);
  // api_domain comes back for the account's data center, e.g. https://www.zohoapis.ca
  const api = out.api_domain || 'https://www.zohoapis.com';
  await db.from('integration_tokens').upsert({
    name: 'zoho', access_token: out.access_token, api_domain: api,
    expires_at: new Date(Date.now() + (out.expires_in ?? 3600) * 1000).toISOString(),
  });
  return { token: out.access_token, api };
}

async function bigin(path: string, init: RequestInit = {}): Promise<Response> {
  const { token, api } = await zohoToken();
  return fetch(`${api}/bigin/v2${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), 'Authorization': `Zoho-oauthtoken ${token}`, 'Content-Type': 'application/json' },
  });
}

async function addBiginNote(contactId: string, title: string, content: string): Promise<string> {
  if (!biginConfigured()) return 'skipped: Bigin not configured';
  if (!/^\d{5,25}$/.test(contactId ?? '')) return 'skipped: no Bigin contact linked';
  const res = await bigin(`/Contacts/${contactId}/Notes`, {
    method: 'POST',
    body: JSON.stringify({ data: [{ Note_Title: title, Note_Content: content }] }),
  });
  const out = await res.json().catch(() => ({}));
  const status = out?.data?.[0]?.status;
  if (!res.ok || status !== 'success') throw new Error(`Bigin note: ${res.status} ${JSON.stringify(out).slice(0, 300)}`);
  return 'ok';
}

// ── EMAIL TO EUGÉNIE ────────────────────────────────────────────────────────

async function emailEugenie(subject: string, heading: string, lines: [string, string][], note: string): Promise<string> {
  if (!RESEND_API_KEY) return 'skipped: RESEND_API_KEY missing';
  const rows = lines.map(([k, v]) =>
    `<div style="background:#faf6f2;border-radius:4px;padding:10px 14px;margin:0 0 8px">
       <div style="font-size:10px;font-weight:600;color:#9a8f87;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 3px">${escapeHtml(k)}</div>
       <div style="font-size:14px;font-weight:500;color:#1a1714;word-break:break-word">${escapeHtml(v || '—')}</div></div>`).join('');
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#faf6f2;font-family:'Helvetica Neue',Arial,sans-serif;color:#1a1714">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
 <div style="background:#fff;border-radius:8px;overflow:hidden;border:1px solid #f2e8e0">
  <div style="background:#1a1714;padding:28px 32px">
   <p style="font-size:11px;font-weight:600;color:#c9806a;letter-spacing:0.18em;text-transform:uppercase;margin:0 0 8px">🔑 Portail client</p>
   <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:400;color:#fff;line-height:1.3;margin:0">${escapeHtml(heading)}</h1>
  </div>
  <div style="padding:28px 32px">${rows}
   <p style="font-size:13px;line-height:1.6;color:#5a524c;margin:16px 0 0">${escapeHtml(note)}</p>
  </div>
  <div style="padding:16px 32px;border-top:1px solid #f2e8e0;font-size:11px;color:#9a8f87;text-align:center">client.eugeniedo.com</div>
 </div>
</div></body></html>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_ADDRESS}>`, to: NOTIFY_EMAIL, subject, html }),
  });
  if (!res.ok) throw new Error(`Resend: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return 'ok';
}

// ── RUDDERSTACK (server-side, analytics only) ───────────────────────────────

async function rudderTrack(event: string, clientId: string, properties: Record<string, unknown>): Promise<string> {
  if (!RUDDERSTACK_WRITE_KEY) return 'skipped: RUDDERSTACK_WRITE_KEY missing';
  const res = await fetch(`${RUDDERSTACK_DATAPLANE}/v1/track`, {
    method: 'POST',
    headers: { 'Authorization': `Basic ${btoa(RUDDERSTACK_WRITE_KEY + ':')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      anonymousId: `portal-${clientId}`,
      event,
      properties,
      context: { library: { name: 'client-portal-edge-function' } },
      timestamp: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`RudderStack: ${res.status}`);
  return 'ok';
}

// Runs the three notifications for one access_log row and records how each went.
async function notify(logId: number, client: any, event: 'login' | 'document_open', doc?: { title: string; kind: string }, docTitles: string[] = []) {
  const when = fmtDate(new Date());
  const name = fullName(client) || 'Client';
  const settle = async (p: () => Promise<string>) => {
    try { return await p(); } catch (e) { console.error(e); return `error: ${String((e as Error).message).slice(0, 300)}`; }
  };

  const noteTitle = event === 'login' ? 'Portail client : connexion' : `Portail client : document ouvert`;
  const noteBody = event === 'login'
    ? `${name} s'est connecté(e) au portail client (client.eugeniedo.com) le ${when}.\nDocuments disponibles : ${docTitles.join(', ') || 'aucun'}.`
    : `${name} a ouvert « ${doc?.title} » dans le portail client (client.eugeniedo.com) le ${when}.`;

  const [bigin_status, email_status, rudderstack_status] = await Promise.all([
    settle(() => addBiginNote(client.bigin_contact_id, noteTitle, noteBody)),
    settle(() => emailEugenie(
      event === 'login' ? `Portail client : ${name} s'est connecté(e)` : `Portail client : ${name} a ouvert « ${doc?.title} »`,
      event === 'login' ? `${name} s'est connecté(e) au portail` : `${name} a ouvert un document`,
      event === 'login'
        ? [['Client', name], ['Courriel', client.email ?? ''], ['Quand', when], ['Documents disponibles', docTitles.join(' · ') || 'aucun']]
        : [['Client', name], ['Courriel', client.email ?? ''], ['Document', doc?.title ?? ''], ['Quand', when]],
      client.bigin_contact_id ? 'Une note a aussi été ajoutée à sa fiche Bigin.' : "Ce client n'est lié à aucun contact Bigin : aucune note n'a été ajoutée.",
    )),
    settle(() => rudderTrack(event === 'login' ? 'Client Portal Login' : 'Client Portal Document Opened', client.id, {
      client_id: client.id, bigin_contact_id: client.bigin_contact_id ?? null, lang: client.lang,
      ...(doc ? { document_kind: doc.kind } : { documents_available: docTitles.length }),
    })),
  ]);
  await db.from('portal_access_log').update({ bigin_status, email_status, rudderstack_status }).eq('id', logId);
}

// ── CLIENT ACTIONS ──────────────────────────────────────────────────────────

async function listDocuments(clientId: string) {
  const { data, error } = await db.from('portal_documents')
    .select('id, title, kind, file_name, content_type, size_bytes, created_at')
    .eq('client_id', clientId).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

async function sessionFromToken(token: unknown) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw new HttpError(401, 'session_expired');
  const { data: s } = await db.from('portal_sessions')
    .select('id, client_id, code_id, expires_at').eq('token_hash', await hmac('session:' + token)).maybeSingle();
  if (!s || new Date(s.expires_at) < new Date()) throw new HttpError(401, 'session_expired');
  // The code may have been revoked or expired since the session started.
  if (s.code_id) {
    const { data: c } = await db.from('portal_access_codes').select('expires_at, revoked_at').eq('id', s.code_id).maybeSingle();
    if (!c || c.revoked_at || new Date(c.expires_at) < new Date()) throw new HttpError(401, 'session_expired');
  }
  const { data: client } = await db.from('portal_clients').select('*').eq('id', s.client_id).maybeSingle();
  if (!client || client.archived) throw new HttpError(401, 'session_expired');
  return { session: s, client };
}

function publicClient(c: any) {
  return { first_name: c.first_name, lang: c.lang };
}

async function actionLogin(req: Request, body: any) {
  const ipHash = (await hmac('ip:' + clientIp(req))).slice(0, 32);
  const since = new Date(Date.now() - 15 * 60_000).toISOString();

  const [{ count: ipFails }, { count: allFails }] = await Promise.all([
    db.from('portal_login_failures').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', since),
    db.from('portal_login_failures').select('id', { count: 'exact', head: true }).gte('created_at', since),
  ]);
  if ((ipFails ?? 0) >= MAX_FAILS_PER_IP || (allFails ?? 0) >= MAX_FAILS_GLOBAL) throw new HttpError(429, 'too_many_attempts');

  const code = normalizeCode(body.code);
  const fail = async (status: number, errCode: string): Promise<never> => {
    await db.from('portal_login_failures').insert({ ip_hash: ipHash });
    // Housekeeping: old failures and sessions are no longer needed.
    background(Promise.all([
      db.from('portal_login_failures').delete().lt('created_at', new Date(Date.now() - 86_400_000).toISOString()),
      db.from('portal_sessions').delete().lt('expires_at', new Date(Date.now() - 86_400_000).toISOString()),
    ]));
    throw new HttpError(status, errCode);
  };
  if (code.length !== 12) return fail(401, 'invalid_code');

  const { data: ac } = await db.from('portal_access_codes')
    .select('id, client_id, expires_at, revoked_at').eq('code_hash', await hmac('code:' + code)).maybeSingle();
  if (!ac) return fail(401, 'invalid_code');
  if (ac.revoked_at || new Date(ac.expires_at) < new Date()) return fail(401, 'expired_code');

  const { data: client } = await db.from('portal_clients').select('*').eq('id', ac.client_id).maybeSingle();
  if (!client || client.archived) return fail(401, 'invalid_code');

  const token = randomToken();
  const { data: session, error } = await db.from('portal_sessions').insert({
    token_hash: await hmac('session:' + token), client_id: client.id, code_id: ac.id,
    expires_at: new Date(Date.now() + SESSION_HOURS * 3_600_000).toISOString(), ip_hash: ipHash,
  }).select('id').single();
  if (error) throw error;

  // via 'link': the button in Eugénie's email logged in on its own. Email security scanners open
  // links too, so the Bigin note and the email wait for a sign of a real person (the page calls
  // `confirm` on the first mouse move, tap, scroll or key, and opening a document also counts).
  // via 'typed': a person typed the code and clicked, so notify right away.
  const via = body.via === 'link' ? 'link' : 'typed';
  const documents = await listDocuments(client.id);
  const { data: log } = await db.from('portal_access_log').insert({
    client_id: client.id, session_id: session.id, event: 'login', via, ip_hash: ipHash,
    user_agent: str(req.headers.get('user-agent'), 300), notified: via === 'typed',
  }).select('id').single();
  if (log && via === 'typed') background(notify(log.id, client, 'login', undefined, documents.map((d) => d.title)));

  return { token, client: publicClient(client), documents, code_expires_at: ac.expires_at };
}

// Sends the login notifications of a link login, once, when the page reports a real person.
async function confirmLogin(session: { id: string }, client: any) {
  const { data: rows } = await db.from('portal_access_log').update({ notified: true })
    .eq('session_id', session.id).eq('event', 'login').eq('notified', false).select('id');
  if (!rows?.length) return;
  const documents = await listDocuments(client.id);
  await notify(rows[0].id, client, 'login', undefined, documents.map((d) => d.title));
}

async function actionConfirm(body: any) {
  const { session, client } = await sessionFromToken(body.token);
  background(confirmLogin(session, client));
  return { ok: true };
}

async function actionDocuments(body: any) {
  const { client } = await sessionFromToken(body.token);
  return { client: publicClient(client), documents: await listDocuments(client.id) };
}

async function actionOpen(req: Request, body: any) {
  const { session, client } = await sessionFromToken(body.token);
  if (!isUuid(body.document_id)) throw new HttpError(404, 'not_found');
  const { data: doc } = await db.from('portal_documents').select('*')
    .eq('id', body.document_id).eq('client_id', client.id).maybeSingle();
  if (!doc) throw new HttpError(404, 'not_found');

  const { data: signed, error } = await db.storage.from(BUCKET).createSignedUrl(doc.storage_path, FILE_LINK_SECONDS);
  if (error || !signed) throw new HttpError(500, 'file_unavailable');

  // Notify only the first time this document is opened in this session.
  const { count } = await db.from('portal_access_log').select('id', { count: 'exact', head: true })
    .eq('session_id', session.id).eq('document_id', doc.id).eq('notified', true);
  const firstOpen = (count ?? 0) === 0;
  const { data: log } = await db.from('portal_access_log').insert({
    client_id: client.id, session_id: session.id, event: 'document_open', document_id: doc.id,
    document_title: doc.title, ip_hash: (await hmac('ip:' + clientIp(req))).slice(0, 32),
    user_agent: str(req.headers.get('user-agent'), 300), notified: firstOpen,
  }).select('id').single();
  if (log && firstOpen) {
    // Opening a document is a person's action: confirm a pending link login first.
    background(confirmLogin(session, client).then(() => notify(log.id, client, 'document_open', { title: doc.title, kind: doc.kind })));
  }

  return { url: signed.signedUrl };
}

async function actionLogout(body: any) {
  if (typeof body.token === 'string' && body.token.length <= 100) {
    await db.from('portal_sessions').delete().eq('token_hash', await hmac('session:' + body.token));
  }
  return { ok: true };
}

// ── ADMIN ACTIONS (Eugénie) ─────────────────────────────────────────────────

async function requireAdmin(req: Request) {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) throw new HttpError(401, 'admin_login_required');
  const { data, error } = await db.auth.getUser(jwt);
  const email = data?.user?.email?.toLowerCase();
  if (error || !email) throw new HttpError(401, 'admin_login_required');
  if (!ADMIN_EMAILS.includes(email)) throw new HttpError(403, 'not_admin');
  return email;
}

function codeStatus(codes: any[]) {
  const active = codes.find((c) => !c.revoked_at);
  if (!active) return { state: 'none' };
  const expired = new Date(active.expires_at) < new Date();
  return { state: expired ? 'expired' : 'active', hint: active.code_hint, expires_at: active.expires_at, created_at: active.created_at };
}

async function adminListClients() {
  const [{ data: clients, error }, { data: codes }, { data: docs }, { data: logs }] = await Promise.all([
    db.from('portal_clients').select('*').order('created_at', { ascending: false }),
    db.from('portal_access_codes').select('client_id, code_hint, expires_at, revoked_at, created_at').is('revoked_at', null),
    db.from('portal_documents').select('client_id'),
    db.from('portal_access_log').select('client_id, created_at').eq('event', 'login').order('created_at', { ascending: false }).limit(2000),
  ]);
  if (error) throw error;
  return {
    clients: (clients ?? []).map((c) => ({
      ...c,
      code: codeStatus((codes ?? []).filter((k) => k.client_id === c.id)),
      document_count: (docs ?? []).filter((d) => d.client_id === c.id).length,
      last_login: (logs ?? []).find((l) => l.client_id === c.id)?.created_at ?? null,
    })),
  };
}

async function adminGetClient(body: any) {
  if (!isUuid(body.client_id)) throw new HttpError(404, 'not_found');
  const [{ data: client }, { data: codes }, { data: docs }, { data: log }] = await Promise.all([
    db.from('portal_clients').select('*').eq('id', body.client_id).maybeSingle(),
    db.from('portal_access_codes').select('code_hint, expires_at, revoked_at, created_at').eq('client_id', body.client_id).order('created_at', { ascending: false }),
    db.from('portal_documents').select('*').eq('client_id', body.client_id).order('created_at', { ascending: false }),
    db.from('portal_access_log').select('created_at, event, via, document_title, bigin_status, email_status, notified')
      .eq('client_id', body.client_id).order('created_at', { ascending: false }).limit(100),
  ]);
  if (!client) throw new HttpError(404, 'not_found');
  return { client, code: codeStatus(codes ?? []), code_history: codes ?? [], documents: docs ?? [], log: log ?? [] };
}

// A Bigin contact as the portal keeps it. Bigin requires Last_Name; First_Name may be empty.
function biginToClient(r: any) {
  const first = str(r.First_Name, 100), last = str(r.Last_Name, 100);
  return {
    id: String(r.id),
    first_name: first || last,
    last_name: first ? last : '',
    email: str(r.Email, 200).toLowerCase(),
    phone: str(r.Mobile || r.Phone, 40),
  };
}

const BIGIN_FIELDS = 'First_Name,Last_Name,Email,Mobile,Phone';

async function fetchBiginContact(id: string) {
  if (!biginConfigured()) throw new HttpError(400, 'bigin_not_configured');
  if (!/^\d{5,25}$/.test(id)) throw new HttpError(400, 'bigin_contact_not_found');
  const res = await bigin(`/Contacts/${id}?fields=${BIGIN_FIELDS}`);
  if (res.status === 204 || res.status === 404) throw new HttpError(404, 'bigin_contact_not_found');
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (out?.code === 'INVALID_DATA' || out?.data?.[0]?.code === 'INVALID_DATA') throw new HttpError(404, 'bigin_contact_not_found');
    throw new HttpError(502, 'bigin_error', JSON.stringify(out).slice(0, 300));
  }
  const r = out?.data?.[0];
  if (!r) throw new HttpError(404, 'bigin_contact_not_found');
  return biginToClient(r);
}

// Name, email and phone always come from Bigin, never from what is typed in the admin.
// Eugénie only chooses the Bigin contact, the language and whether the client is archived.
//   new client:      {client: {bigin_contact_id, lang}}
//   existing client: {client: {id, lang, archived}}, plus bigin_contact_id to switch contact,
//                    or refresh: true to pull the details from Bigin again.
async function adminSaveClient(body: any) {
  const c = body.client ?? {};
  const existing = isUuid(c.id)
    ? (await db.from('portal_clients').select('*').eq('id', c.id).maybeSingle()).data
    : null;
  if (isUuid(c.id) && !existing) throw new HttpError(404, 'not_found');

  const biginId = str(c.bigin_contact_id, 30).replace(/\D/g, '') || existing?.bigin_contact_id || '';
  const row: Record<string, unknown> = { lang: c.lang === 'en' ? 'en' : 'fr', archived: !!c.archived };

  if (!existing || biginId !== existing.bigin_contact_id || body.refresh) {
    if (!biginId) throw new HttpError(400, 'bigin_contact_required');
    const b = await fetchBiginContact(biginId);
    // One portal client per Bigin contact.
    const { data: dup } = await db.from('portal_clients').select('id, first_name, last_name')
      .eq('bigin_contact_id', b.id).neq('id', existing?.id ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
    if (dup) throw new HttpError(409, 'bigin_contact_already_linked', dup.id);
    Object.assign(row, {
      bigin_contact_id: b.id, first_name: b.first_name, last_name: b.last_name || null,
      email: b.email || null, phone: b.phone || null, bigin_synced_at: new Date().toISOString(),
    });
  }

  const q = existing
    ? db.from('portal_clients').update(row).eq('id', existing.id).select('*').single()
    : db.from('portal_clients').insert(row).select('*').single();
  const { data, error } = await q;
  if (error) throw error;
  return { client: data };
}

// One search box: a name, an email, a phone number, a Bigin contact ID, or a contact's
// Bigin address pasted from the browser (…/contacts/797750000001234567).
async function adminBiginSearch(body: any) {
  if (!biginConfigured()) throw new HttpError(400, 'bigin_not_configured');
  const q = str(body.q ?? body.email ?? body.word, 300);
  if (q.length < 2) throw new HttpError(400, 'search_required');

  const idMatch = q.match(/contacts\/(\d{10,25})/i) ?? q.match(/^\s*(\d{15,25})\s*$/);
  if (idMatch) {
    try { return { contacts: [await fetchBiginContact(idMatch[1])] }; }
    catch (e) { if (e instanceof HttpError && e.code === 'bigin_contact_not_found') return { contacts: [] }; throw e; }
  }

  const digits = q.replace(/\D/g, '');
  const qs = q.includes('@') ? `email=${encodeURIComponent(q)}`
    : digits.length >= 7 && /^[\d\s()+.-]+$/.test(q) ? `phone=${encodeURIComponent(q)}`
    : `word=${encodeURIComponent(q)}`;
  const res = await bigin(`/Contacts/search?${qs}&fields=${BIGIN_FIELDS}`);
  if (res.status === 204) return { contacts: [] };
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, 'bigin_error', JSON.stringify(out).slice(0, 300));

  const contacts = (out.data ?? []).slice(0, 20).map(biginToClient);
  // Show which results already have a portal client.
  const ids = contacts.map((c: any) => c.id);
  const { data: linked } = ids.length
    ? await db.from('portal_clients').select('id, bigin_contact_id').in('bigin_contact_id', ids)
    : { data: [] as any[] };
  return {
    contacts: contacts.map((c: any) => ({ ...c, portal_client_id: linked?.find((l) => l.bigin_contact_id === c.id)?.id ?? null })),
  };
}

async function adminNewCode(body: any) {
  if (!isUuid(body.client_id)) throw new HttpError(404, 'not_found');
  const now = new Date().toISOString();
  // One code per client: the previous one stops working.
  await db.from('portal_access_codes').update({ revoked_at: now }).eq('client_id', body.client_id).is('revoked_at', null);
  const code = newCode();
  const normalized = normalizeCode(code);
  const expires_at = new Date(Date.now() + CODE_DAYS * 86_400_000).toISOString();
  const { error } = await db.from('portal_access_codes').insert({
    client_id: body.client_id, code_hash: await hmac('code:' + normalized), code_hint: normalized.slice(-4), expires_at,
  });
  if (error) throw error;
  return { code, expires_at };
}

async function adminExtendCode(body: any) {
  if (!isUuid(body.client_id)) throw new HttpError(404, 'not_found');
  const expires_at = new Date(Date.now() + CODE_DAYS * 86_400_000).toISOString();
  const { data, error } = await db.from('portal_access_codes').update({ expires_at })
    .eq('client_id', body.client_id).is('revoked_at', null).select('id');
  if (error) throw error;
  if (!data?.length) throw new HttpError(400, 'no_active_code');
  return { expires_at };
}

async function adminRevokeCode(body: any) {
  if (!isUuid(body.client_id)) throw new HttpError(404, 'not_found');
  await db.from('portal_access_codes').update({ revoked_at: new Date().toISOString() }).eq('client_id', body.client_id).is('revoked_at', null);
  return { ok: true };
}

async function adminUploadUrl(body: any) {
  if (!isUuid(body.client_id)) throw new HttpError(404, 'not_found');
  const safe = str(body.file_name, 120).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-') || 'document';
  const path = `${body.client_id}/${crypto.randomUUID()}-${safe}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new HttpError(500, 'upload_unavailable', error?.message);
  return { upload_url: data.signedUrl, path };
}

async function adminAddDocument(body: any) {
  if (!isUuid(body.client_id)) throw new HttpError(404, 'not_found');
  const path = str(body.path, 400);
  if (!path.startsWith(body.client_id + '/')) throw new HttpError(400, 'bad_path');
  // The file must really be in storage before it is listed for the client.
  const { error: checkErr } = await db.storage.from(BUCKET).createSignedUrl(path, 10);
  if (checkErr) throw new HttpError(400, 'file_missing');
  const { data, error } = await db.from('portal_documents').insert({
    client_id: body.client_id, storage_path: path,
    title: str(body.title, 200) || str(body.file_name, 200) || 'Document',
    kind: body.kind === 'other' ? 'other' : 'valuation',
    file_name: str(body.file_name, 200) || null, content_type: str(body.content_type, 120) || null,
    size_bytes: Number.isFinite(body.size_bytes) ? body.size_bytes : null,
  }).select('*').single();
  if (error) throw error;
  return { document: data };
}

async function adminDeleteDocument(body: any) {
  if (!isUuid(body.document_id)) throw new HttpError(404, 'not_found');
  const { data: doc } = await db.from('portal_documents').select('storage_path').eq('id', body.document_id).maybeSingle();
  if (!doc) throw new HttpError(404, 'not_found');
  await db.storage.from(BUCKET).remove([doc.storage_path]);
  await db.from('portal_documents').delete().eq('id', body.document_id);
  return { ok: true };
}

async function adminPreviewDocument(body: any) {
  if (!isUuid(body.document_id)) throw new HttpError(404, 'not_found');
  const { data: doc } = await db.from('portal_documents').select('storage_path').eq('id', body.document_id).maybeSingle();
  if (!doc) throw new HttpError(404, 'not_found');
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(doc.storage_path, FILE_LINK_SECONDS);
  if (error || !data) throw new HttpError(500, 'file_unavailable');
  return { url: data.signedUrl };
}

async function adminStatus() {
  return {
    bigin: biginConfigured(), email: !!RESEND_API_KEY, rudderstack: !!RUDDERSTACK_WRITE_KEY,
    code_days: CODE_DAYS, notify_email: NOTIFY_EMAIL,
  };
}

const ADMIN_ACTIONS: Record<string, (body: any) => Promise<unknown>> = {
  admin_status: adminStatus,
  admin_list_clients: adminListClients,
  admin_get_client: adminGetClient,
  admin_save_client: adminSaveClient,
  admin_bigin_search: adminBiginSearch,
  admin_new_code: adminNewCode,
  admin_extend_code: adminExtendCode,
  admin_revoke_code: adminRevokeCode,
  admin_upload_url: adminUploadUrl,
  admin_add_document: adminAddDocument,
  admin_delete_document: adminDeleteDocument,
  admin_preview_document: adminPreviewDocument,
};

// ── ROUTER ──────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'method_not_allowed' });

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    if (action === 'login') return json(req, 200, await actionLogin(req, body));
    if (action === 'documents') return json(req, 200, await actionDocuments(body));
    if (action === 'open') return json(req, 200, await actionOpen(req, body));
    if (action === 'logout') return json(req, 200, await actionLogout(body));
    if (action === 'confirm') return json(req, 200, await actionConfirm(body));

    if (ADMIN_ACTIONS[action]) {
      await requireAdmin(req);
      return json(req, 200, await ADMIN_ACTIONS[action](body));
    }
    return json(req, 400, { error: 'unknown_action' });
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.status >= 500) console.error(e.message);
      return json(req, e.status, { error: e.code, ...(['bigin_error', 'bigin_contact_already_linked'].includes(e.code) ? { detail: e.message } : {}) });
    }
    console.error(e);
    return json(req, 500, { error: 'server_error' });
  }
});
