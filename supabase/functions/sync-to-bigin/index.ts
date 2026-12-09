// sync-to-bigin
// Supabase Edge Function. Sends every website form to Bigin (Zoho, Canada data center):
// creates or updates the Contact and, depending on the form, an Inquiry.
// send-lead-email is separate and unchanged.
//
// Called by Postgres (see supabase/migrations/20261209000000_bigin_sync.sql):
//   {type: 'INSERT', table: 'leads' | 'newsletter', id}   trigger, right after each insert
//   {retry: true}                                         pg_cron, every 10 minutes
// Each call must carry the header x-sync-secret = BIGIN_SYNC_SECRET.
// The function answers at once and does the work in the background.
//
// What each row creates (rules from GitHub issue #2 and the Notion page
// "Website Forms → Bigin — Inventory & Sync Rules"):
//   contact form  Buyer / Investor → Buyer inquiry (Investor: + tag), Seller → Seller inquiry,
//                 Buyer & Seller → both, Just exploring / empty → note on the contact
//   valuation     Seller inquiry          quiz  Buyer inquiry (+ "Quiz results" note)
//   newsletter    contact only, tag Newsletter, Marketing Consent
// An open inquiry in the same sub-pipeline gets a note instead of a new inquiry.
// An open opportunity gets a note and a task instead of any inquiry.
//
// The result is saved on the row: bigin_status (pending, synced, skipped, failed),
// bigin_contact_id, bigin_inquiry_ids, bigin_error, bigin_attempts, bigin_synced_at.
// After the 5th failed attempt, contact@eugeniedo.com gets one email.
//
// Deploy: `supabase functions deploy sync-to-bigin --no-verify-jwt`, or create the function
// in the dashboard, paste this file, and turn OFF "Enforce JWT verification"
// (the function checks x-sync-secret itself). Secrets: see README "Website forms → Bigin".

import { createClient } from 'jsr:@supabase/supabase-js@2';

// ── CONFIG ──────────────────────────────────────────────────────────────────

const env = (k: string, d = '') => Deno.env.get(k) ?? d;

const SUPABASE_URL       = env('SUPABASE_URL');
const SERVICE_ROLE_KEY   = env('SUPABASE_SERVICE_ROLE_KEY');
const SYNC_SECRET        = env('BIGIN_SYNC_SECRET');

// Own refresh token (scopes ZohoBigin.modules.ALL,ZohoBigin.settings.ALL) and own cache row
// 'zoho_sync': the portal's 'zoho' row holds a token with fewer scopes.
const ZOHO_CLIENT_ID     = env('ZOHO_CLIENT_ID');
const ZOHO_CLIENT_SECRET = env('ZOHO_CLIENT_SECRET');
const ZOHO_REFRESH_TOKEN = env('ZOHO_SYNC_REFRESH_TOKEN');
const ZOHO_ACCOUNTS_URL  = env('ZOHO_ACCOUNTS_URL', 'https://accounts.zoho.com');
const TOKEN_ROW          = 'zoho_sync';

const RESEND_API_KEY     = env('RESEND_API_KEY');
const ALERT_EMAIL        = env('BIGIN_ALERT_EMAIL', 'contact@eugeniedo.com');
const FROM               = 'Synchro Bigin – eugeniedo.com <allo@mail.eugeniedo.com>';

const MAX_ATTEMPTS       = 5;
const TIME_ZONE          = 'America/Toronto';
const CLOSING_DAYS       = 90;

const SOURCE_CONTACT     = 'eugeniedo.com-contact';
const SOURCE_ESTIMATION  = 'eugeniedo.com-estimation';
const SOURCE_QUIZ        = 'quiz.eugeniedo.com';

const BUYER  = 'Buyer inquiries';
const SELLER = 'Seller inquiries';

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// ── SMALL HELPERS ───────────────────────────────────────────────────────────

type Row = Record<string, any>;
type Sub = typeof BUYER | typeof SELLER;

// Everything in a row comes from a public form: trim and cap it.
function s(v: unknown, max = 255): string {
  return String(v ?? '').trim().slice(0, max);
}
// Single-line fields: no line breaks.
function line(v: unknown, max = 255): string {
  return s(v, 2000).replace(/\s*[\r\n]+\s*/g, ' ').slice(0, max);
}

function isValidEmail(v: unknown): v is string {
  return typeof v === 'string' && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(v.trim());
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

function torontoDate(plusDays = 0): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + plusDays);
  return d.toISOString().slice(0, 10);
}

function escapeHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function background(p: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p.catch((e) => console.error(e)));
  else p.catch((e) => console.error(e));
}

// Constant-time compare for the shared secret.
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

// ── ZOHO / BIGIN API ────────────────────────────────────────────────────────

async function zohoToken(): Promise<{ token: string; api: string }> {
  const { data: cached } = await db.from('integration_tokens').select('*').eq('name', TOKEN_ROW).maybeSingle();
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
  const api = out.api_domain || 'https://www.zohoapis.com';   // https://www.zohoapis.ca for Canada
  await db.from('integration_tokens').upsert({
    name: TOKEN_ROW, access_token: out.access_token, api_domain: api,
    expires_at: new Date(Date.now() + (out.expires_in ?? 3600) * 1000).toISOString(),
  });
  return { token: out.access_token, api };
}

// Calls Bigin and returns the JSON (null for 204 No Content). Throws on any error,
// including a per-record error inside a 2xx answer.
async function bigin(path: string, init: { method?: string; body?: unknown } = {}): Promise<any> {
  const { token, api } = await zohoToken();
  const res = await fetch(`${api}/bigin/v2${path}`, {
    method: init.method ?? 'GET',
    headers: { 'Authorization': `Zoho-oauthtoken ${token}`, 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (res.status === 204) return null;
  const text = await res.text();
  let out: any = null;
  try { out = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  const rec = Array.isArray(out?.data) ? out.data[0] : null;
  if (!res.ok || (rec?.status && rec.status !== 'success' && rec.code !== 'DUPLICATE_DATA')) {
    throw new Error(`Bigin ${init.method ?? 'GET'} ${path.split('?')[0]}: ${res.status} ${text.slice(0, 400)}`);
  }
  return out;
}

// id of the record a write created or matched.
function writtenId(out: any): string {
  const id = out?.data?.[0]?.details?.id;
  if (!id) throw new Error(`Bigin: no id in answer ${JSON.stringify(out).slice(0, 300)}`);
  return String(id);
}

// ── FIELD NAMES, LOOKED UP AT RUNTIME ───────────────────────────────────────
// Custom fields are found by their label. Cached for an hour per function instance.

type Field = { label: string; api: string; type: string; picklist: { actual: string; display: string }[] };
type Meta = {
  contact: Record<string, Field | undefined>;
  pipeline: Record<string, Field | undefined>;
  inquiries: { id: string; name: string };
};
let metaCache: { at: number; meta: Meta } | null = null;

const CONTACT_LABELS  = ['Contact Type', 'Preferred Language', 'Marketing Consent',
  'UTM Source', 'UTM Medium', 'UTM Campaign', 'UTM Term', 'UTM Content'];
const PIPELINE_LABELS = ['Lead Source', 'Form', 'Property Address',
  'UTM Source', 'UTM Medium', 'UTM Campaign', 'UTM Term', 'UTM Content'];
const UTM_LABELS: [string, string][] = [
  ['UTM Source', 'utm_source'], ['UTM Medium', 'utm_medium'], ['UTM Campaign', 'utm_campaign'],
  ['UTM Term', 'utm_term'], ['UTM Content', 'utm_content'],
];

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function fieldsByLabel(module: string, labels: string[]): Promise<Record<string, Field | undefined>> {
  const out = await bigin(`/settings/fields?module=${module}`);
  const all: any[] = out?.fields ?? [];
  const map: Record<string, Field | undefined> = {};
  for (const label of labels) {
    const f = all.find((x) => norm(x.field_label ?? '') === norm(label));
    if (!f) { console.warn(`sync-to-bigin: no field "${label}" in ${module}, skipped`); continue; }
    map[label] = {
      label,
      api: f.api_name,
      type: f.data_type,
      picklist: (f.pick_list_values ?? []).map((p: any) => ({
        actual: String(p.actual_value ?? p.display_value ?? ''),
        display: String(p.display_value ?? p.actual_value ?? ''),
      })),
    };
  }
  return map;
}

async function meta(): Promise<Meta> {
  if (metaCache && Date.now() - metaCache.at < 3600_000) return metaCache.meta;
  const [contact, pipeline, layouts] = await Promise.all([
    fieldsByLabel('Contacts', CONTACT_LABELS),
    fieldsByLabel('Pipelines', PIPELINE_LABELS),
    bigin('/settings/layouts?module=Pipelines'),
  ]);
  // Each team pipeline is a layout of the Pipelines module.
  const all: any[] = layouts?.layouts ?? [];
  const inq = all.find((l) => norm(l.name ?? '') === 'inquiries') ?? all.find((l) => /inquir/i.test(l.name ?? ''));
  if (!inq) throw new Error(`Bigin: no "Inquiries" team pipeline among ${all.map((l) => l.name).join(', ')}`);
  const m: Meta = { contact, pipeline, inquiries: { id: String(inq.id), name: inq.name } };
  metaCache = { at: Date.now(), meta: m };
  return m;
}

// Value for a picklist field: the option whose value or display name matches, ignoring
// case, spaces and punctuation. No match: nothing is written, and the reason is added to
// `warn` (saved in bigin_error) so a renamed option shows up instead of failing silently.
function pick(f: Field | undefined, value: string, warn?: string[]): string | null {
  if (!f) return null;
  if (!f.picklist.length) return value;
  const want = norm(value);
  const hit = f.picklist.find((p) => norm(p.actual) === want || norm(p.display) === want);
  // Send the label shown in Bigin: a renamed built-in option (e.g. Lead Source
  // "Advertisement" renamed "Website") keeps its old actual_value, and writing that
  // old value shows the old name on the record.
  if (hit) return hit.display || hit.actual;
  warn?.push(`${f.label}: no option "${value}" (options: ${f.picklist.map((p) => p.actual).join(', ').slice(0, 300)})`);
  return null;
}

// ── WHAT A ROW IS ───────────────────────────────────────────────────────────

type Plan = {
  form: 'Contact form' | 'Valuation (ads)' | 'Valuation (website)' | 'Quiz' | 'Newsletter';
  subs: Sub[];          // inquiries to create
  tags: string[];
  consent: boolean;
  contactNote: boolean; // "Just exploring": the message goes on the contact
};

const ROLE: Record<string, { subs: Sub[]; tags?: string[] }> = {
  'buyer': { subs: [BUYER] }, 'acheteur': { subs: [BUYER] },
  'seller': { subs: [SELLER] }, 'vendeur': { subs: [SELLER] },
  'buyer & seller': { subs: [BUYER, SELLER] }, 'acheteur et vendeur': { subs: [BUYER, SELLER] },
  'investor': { subs: [BUYER], tags: ['Investor'] }, 'investisseur': { subs: [BUYER], tags: ['Investor'] },
};

function plan(table: string, r: Row): Plan | null {
  if (table === 'newsletter') {
    return { form: 'Newsletter', subs: [], tags: ['Newsletter'], consent: true, contactNote: false };
  }
  const consent = r.marketing_consent === true;
  if (r.source === SOURCE_CONTACT) {
    const role = ROLE[s(r.role).toLowerCase()];
    if (!role) return { form: 'Contact form', subs: [], tags: [], consent, contactNote: true };
    return { form: 'Contact form', subs: role.subs, tags: role.tags ?? [], consent, contactNote: false };
  }
  if (r.source === SOURCE_ESTIMATION) {
    const form = r.form_id === 'estimation-ads' ? 'Valuation (ads)' : 'Valuation (website)';
    return { form, subs: [SELLER], tags: [], consent, contactNote: false };
  }
  if (r.source === SOURCE_QUIZ || (isEmpty(r.source) && !isEmpty(r.top_match))) {
    return { form: 'Quiz', subs: [BUYER], tags: [], consent, contactNote: false };
  }
  return null;
}

// ── TEXT FOR BIGIN ──────────────────────────────────────────────────────────

function names(r: Row, email: string) {
  const first = line(r.first_name, 40);
  const last = line(r.last_name, 80) || first || email.split('@')[0].slice(0, 80);
  return { first, last, full: [first, line(r.last_name, 80)].filter(Boolean).join(' ') || last };
}

function propertyAddress(r: Row): string {
  const addr = line(r.property_address, 200);
  if (!addr) return '';
  const unit = line(r.property_unit, 30);
  const city = line(r.property_city, 80);
  return line(`${addr}${unit ? `, app. ${unit}` : ''}${city ? `, ${city}` : ''}`, 255);
}

function topMatchLine(r: Row): string {
  if (isEmpty(r.top_match)) return '';
  const region = line(r.top_match_region, 80);
  const pct = isEmpty(r.match_pct) ? '' : ` – ${line(r.match_pct, 10)}%`;
  return `Top match: ${line(r.top_match, 120)}${region ? ` (${region})` : ''}${pct}`;
}

// Top 5 from leads.matches. Accepts an array of objects or of strings, so a change
// in the quiz's exact shape doesn't break the sync.
function quizResults(r: Row): string {
  let m = r.matches;
  if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return ''; } }
  if (!Array.isArray(m) || !m.length) return '';
  return m.slice(0, 5).map((x: any, i: number) => {
    if (typeof x !== 'object' || x === null) return `${i + 1}. ${line(x, 120)}`;
    const rank = x.rank ?? i + 1;
    const name = line(x.name ?? x.neighbourhood ?? x.neighborhood ?? x.title ?? x.match, 120);
    const region = line(x.region ?? x.top_match_region ?? '', 80);
    const pctRaw = x.pct ?? x.match_pct ?? x.percent ?? x.score;
    const pct = isEmpty(pctRaw) ? '' : ` – ${line(pctRaw, 10)}%`;
    return `${line(rank, 3)}. ${name}${region ? ` (${region})` : ''}${pct}`;
  }).join('\n');
}

function description(p: Plan, r: Row): string {
  if (p.form === 'Contact form') return s(r.message, 3000);
  if (p.form === 'Quiz') return [s(r.question, 2500), topMatchLine(r)].filter(Boolean).join('\n\n');
  // Valuation
  return [propertyAddress(r) && `Property: ${propertyAddress(r)}`, r.source_url && `Page: ${line(r.source_url, 500)}`]
    .filter(Boolean).join('\n');
}

function utmLine(r: Row): string {
  return UTM_LABELS.map(([label, col]) => (r[col] ? `${label}: ${line(r[col], 120)}` : null)).filter(Boolean).join(' · ');
}

// Full submission, used for notes on existing records.
function submissionText(p: Plan, r: Row): string {
  const parts = [
    `Form: ${p.form}`,
    r.role ? `Role: ${line(r.role, 60)}` : '',
    r.phone ? `Phone: ${line(r.phone, 40)}` : '',
    p.form === 'Contact form' && r.message ? `Message:\n${s(r.message, 3000)}` : '',
    p.form === 'Quiz' ? description(p, r) : '',
    p.form === 'Quiz' && quizResults(r) ? `Quiz results:\n${quizResults(r)}` : '',
    p.form.startsWith('Valuation') && propertyAddress(r) ? `Property: ${propertyAddress(r)}` : '',
    r.source_url ? `Page: ${line(r.source_url, 500)}` : '',
    utmLine(r),
    `Received: ${new Date(r.created_at ?? Date.now()).toLocaleString('en-CA', { timeZone: TIME_ZONE })}`,
  ];
  return parts.filter(Boolean).join('\n');
}

// ── CONTACT ─────────────────────────────────────────────────────────────────

async function findContact(email: string, m: Meta): Promise<Row | null> {
  const out = await bigin(`/Contacts/search?email=${encodeURIComponent(email)}`);
  const hit = (out?.data ?? []).find((c: any) => String(c.Email ?? '').toLowerCase() === email);
  if (!hit) return null;
  const custom = Object.values(m.contact).filter(Boolean).map((f) => f!.api);
  const fields = ['First_Name', 'Last_Name', 'Email', 'Mobile', ...custom].join(',');
  const full = await bigin(`/Contacts/${hit.id}?fields=${fields}`);
  return full?.data?.[0] ?? hit;
}

// Creates the contact, or fills in only what is empty on the existing one.
async function upsertContact(p: Plan, r: Row, email: string, m: Meta, warn: string[]): Promise<string> {
  const c = m.contact;
  const n = names(r, email);
  const want: Row = {
    First_Name: n.first || null,
    Last_Name: n.last,
    Mobile: line(r.phone, 30) || null,
  };
  if (c['Contact Type']) want[c['Contact Type'].api] = pick(c['Contact Type'], 'Client', warn);
  const lang = s(r.lang, 5).toUpperCase();
  if (c['Preferred Language'] && lang) want[c['Preferred Language'].api] = pick(c['Preferred Language'], lang, warn);

  const existing = await findContact(email, m);

  // UTMs: first touch, written only if the contact has none.
  const utmFields = UTM_LABELS.filter(([label]) => c[label]);
  const hasUtm = existing && utmFields.some(([label]) => !isEmpty(existing[c[label]!.api]));
  if (!hasUtm) for (const [label, col] of utmFields) want[c[label]!.api] = line(r[col], 255) || null;

  const consentField = c['Marketing Consent'];
  const consentValue = consentField?.type === 'boolean' ? true : pick(consentField, 'Yes', warn) ?? 'Yes';

  if (!existing) {
    const rec: Row = { Email: email };
    for (const [k, v] of Object.entries(want)) if (!isEmpty(v)) rec[k] = v;
    if (p.consent && consentField) rec[consentField.api] = consentValue;
    const out = await bigin('/Contacts', { method: 'POST', body: { data: [rec], trigger: ['workflow'] } });
    return writtenId(out);   // also the matched id on DUPLICATE_DATA
  }

  const patch: Row = {};
  for (const [k, v] of Object.entries(want)) {
    if (!isEmpty(v) && isEmpty(existing[k])) patch[k] = v;
  }
  // Last_Name is never empty in Bigin, so the fallback name never replaces a real one.
  delete patch.Last_Name;
  if (p.consent && consentField) {
    const cur = existing[consentField.api];
    if (cur !== true && String(cur ?? '').toLowerCase() !== 'yes') patch[consentField.api] = consentValue;
  }
  if (Object.keys(patch).length) {
    await bigin(`/Contacts/${existing.id}`, { method: 'PUT', body: { data: [patch] } });
  }
  return String(existing.id);
}

async function addTags(contactId: string, tags: string[]) {
  if (!tags.length) return;
  try {
    await bigin('/Contacts/actions/add_tags', {
      method: 'POST', body: { tags: tags.map((name) => ({ name })), ids: [contactId] },
    });
  } catch (e) {
    // Older form of the same call.
    console.warn('add_tags (body) failed, trying query form:', String(e));
    await bigin(`/Contacts/actions/add_tags?ids=${contactId}&tag_names=${encodeURIComponent(tags.join(','))}`, { method: 'POST' });
  }
}

async function addNote(module: 'Contacts' | 'Pipelines', id: string, title: string, content: string) {
  await bigin(`/${module}/${id}/Notes`, {
    method: 'POST', body: { data: [{ Note_Title: line(title, 120), Note_Content: s(content, 30000) }] },
  });
}

// ── INQUIRIES ───────────────────────────────────────────────────────────────

const CLOSED_STAGE = /^(converted|lost|closed won|closed lost|expired)/i;
const isOpen = (stage: any) => !CLOSED_STAGE.test(s(stage?.name ?? stage).replace(/[^\p{L}\s/]/gu, '').trim());

type Related = { inquiries: Row[]; opportunities: Row[] };

// The contact's open inquiries and open opportunities.
async function openRecords(contactId: string, m: Meta): Promise<Related> {
  const out = await bigin(`/Contacts/${contactId}/Pipelines?fields=Deal_Name,Stage,Sub_Pipeline,Pipeline,Owner&per_page=200`);
  const all: Row[] = (out?.data ?? []).filter((d: Row) => isOpen(d.Stage));
  const pipeId = (d: Row) => String(d.Pipeline?.id ?? '');
  const pipeName = (d: Row) => String(d.Pipeline?.name ?? '');
  return {
    inquiries: all.filter((d) => pipeId(d) === m.inquiries.id || /inquir/i.test(pipeName(d))),
    opportunities: all.filter((d) => pipeId(d) !== m.inquiries.id && /opportunit/i.test(pipeName(d))),
  };
}

const subName = (d: Row) => String(d.Sub_Pipeline?.name ?? d.Sub_Pipeline ?? '');

async function createInquiry(sub: Sub, p: Plan, r: Row, email: string, contactId: string, m: Meta, warn: string[]): Promise<string> {
  const f = m.pipeline;
  const n = names(r, email);
  const addr = p.form.startsWith('Valuation') ? propertyAddress(r) : '';
  const kind = sub === BUYER ? 'Buyer' : 'Seller';
  const rec: Row = {
    Deal_Name: line(`${n.full} – ${kind}${sub === SELLER && addr ? ` – ${addr}` : ''}`, 120),
    Pipeline: { id: m.inquiries.id, name: m.inquiries.name },
    Sub_Pipeline: sub,
    Stage: 'New',
    Contact_Name: { id: contactId },
    Closing_Date: torontoDate(CLOSING_DAYS),
  };
  const desc = description(p, r);
  if (desc) rec.Description = desc;
  const set = (label: string, v: string | null) => { if (f[label] && !isEmpty(v)) rec[f[label]!.api] = v; };
  set('Lead Source', pick(f['Lead Source'], 'Website', warn));
  set('Form', pick(f['Form'], p.form, warn));
  set('Property Address', addr || null);
  for (const [label, col] of UTM_LABELS) set(label, line(r[col], 255) || null);
  const out = await bigin('/Pipelines', { method: 'POST', body: { data: [rec], trigger: ['workflow'] } });
  return writtenId(out);
}

// Task for the opportunity's owner. Bigin refuses $se_module "Pipelines" on tasks
// (live test, INVALID_DATA); pipeline records are "Deals" internally. If that is refused
// too, the task is still created, unlinked, with the client's name and email in its subject.
async function addTask(opp: Row, subject: string, who: string, details: string, warn: string[]) {
  const base: Row = {
    Due_Date: torontoDate(0),
    Priority: 'High',
    Description: s(details, 30000),
  };
  if (opp.Owner?.id) base.Owner = { id: String(opp.Owner.id) };
  const post = (rec: Row) => bigin('/Tasks', { method: 'POST', body: { data: [rec], trigger: ['workflow'] } });
  try {
    await post({ ...base, Subject: subject, What_Id: { id: String(opp.id) }, $se_module: 'Deals' });
  } catch (e) {
    warn.push(`task not linked to the opportunity: ${String(e).slice(0, 300)}`);
    await post({ ...base, Subject: line(`${subject}: ${who}`, 250) });
  }
}

// ── ONE ROW ─────────────────────────────────────────────────────────────────

type Result = { status: 'synced' | 'skipped'; contactId?: string; inquiryIds: string[]; note?: string };

async function syncRow(table: string, r: Row, progress: { contactId?: string; inquiryIds: string[] }): Promise<Result> {
  const email = s(r.email, 254).toLowerCase();
  if (!isValidEmail(email)) return { status: 'skipped', inquiryIds: [], note: 'no valid email' };
  const p = plan(table, r);
  if (!p) return { status: 'skipped', inquiryIds: [], note: `unknown form (source: ${line(r.source, 60) || 'empty'})` };

  const m = await meta();
  const warnings: string[] = [];
  const contactId = await upsertContact(p, r, email, m, warnings);
  progress.contactId = contactId;
  await addTags(contactId, p.tags);
  const done = (res: Omit<Result, 'note'> & { note?: string }): Result =>
    ({ ...res, note: [...new Set([res.note, ...warnings].filter(Boolean))].join(' | ') || undefined });

  if (p.contactNote) {
    if (s(r.message)) await addNote('Contacts', contactId, 'Website message (contact form)', submissionText(p, r));
    return done({ status: 'synced', contactId, inquiryIds: [] });
  }
  if (!p.subs.length) return done({ status: 'synced', contactId, inquiryIds: [] });

  // An earlier attempt already created the inquiries: don't create them twice.
  const earlier: string[] = Array.isArray(r.bigin_inquiry_ids) ? r.bigin_inquiry_ids.filter(Boolean) : [];
  if (earlier.length) return done({ status: 'synced', contactId, inquiryIds: earlier });

  const open = await openRecords(contactId, m);
  const body = submissionText(p, r);

  // Active client: note + task on the opportunity, no inquiry.
  if (open.opportunities.length) {
    const opp = open.opportunities[0];
    await addNote('Pipelines', String(opp.id), `New website form (${p.form})`, body);
    // A failed task must not fail the row: a retry would add the note again.
    try { await addTask(opp, 'Website form from an active client', `${names(r, email).full} (${email})`, body, warnings); }
    catch (e) { warnings.push(`task: ${String(e).slice(0, 400)}`); }
    return done({ status: 'synced', contactId, inquiryIds: [], note: `active client: note + task on opportunity ${opp.id}` });
  }

  for (const sub of p.subs) {
    const same = open.inquiries.find((d) => subName(d).toLowerCase() === sub.toLowerCase());
    if (same) {
      await addNote('Pipelines', String(same.id), `New website form (${p.form})`, body);
      continue;
    }
    const id = await createInquiry(sub, p, r, email, contactId, m, warnings);
    progress.inquiryIds.push(id);
    if (p.form === 'Quiz' && quizResults(r)) {
      try { await addNote('Pipelines', id, 'Quiz results', quizResults(r)); }
      catch (e) { warnings.push(`quiz note: ${String(e).slice(0, 300)}`); }
    }
  }
  return done({ status: 'synced', contactId, inquiryIds: progress.inquiryIds });
}

async function processRow(table: string, id: string) {
  const { data: row, error } = await db.rpc('bigin_claim', { p_table: table, p_id: id });
  if (error) throw new Error(`bigin_claim: ${error.message}`);
  if (!row) return;   // already synced, skipped, out of attempts, or being synced

  const progress = { contactId: undefined as string | undefined, inquiryIds: [] as string[] };
  try {
    const res = await syncRow(table, row, progress);
    await db.from(table).update({
      bigin_status: res.status,
      bigin_contact_id: res.contactId ?? null,
      bigin_inquiry_ids: res.inquiryIds.length ? res.inquiryIds : null,
      bigin_error: res.note ?? null,
      bigin_synced_at: res.status === 'synced' ? new Date().toISOString() : null,
    }).eq('id', row.id);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 2000);
    console.error(`sync-to-bigin ${table} ${id}:`, msg);
    await db.from(table).update({
      bigin_status: 'failed',
      bigin_error: msg,
      // Keep what was done, so a retry doesn't create the same inquiry twice.
      bigin_contact_id: progress.contactId ?? row.bigin_contact_id ?? null,
      bigin_inquiry_ids: progress.inquiryIds.length ? progress.inquiryIds : (row.bigin_inquiry_ids ?? null),
    }).eq('id', row.id);
    if ((row.bigin_attempts ?? 0) >= MAX_ATTEMPTS) await alertEugenie(table, row, msg);
  }
}

// ── LAST FAILURE: ONE EMAIL ─────────────────────────────────────────────────

async function alertEugenie(table: string, row: Row, error: string) {
  if (!RESEND_API_KEY) { console.error('sync-to-bigin: RESEND_API_KEY missing, no alert sent'); return; }
  const shown = Object.entries(row)
    .filter(([k, v]) => !k.startsWith('bigin_') && !isEmpty(v))
    .map(([k, v]) => `<tr><td style="padding:4px 10px 4px 0;color:#9a8f87;vertical-align:top">${escapeHtml(k)}</td>
      <td style="padding:4px 0;word-break:break-word">${escapeHtml(s(typeof v === 'object' ? JSON.stringify(v) : v, 3000))}</td></tr>`)
    .join('');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1a1714;max-width:640px">
    <p>Un formulaire du site n'a pas pu être ajouté à Bigin après ${MAX_ATTEMPTS} essais.
    Le lead n'est pas perdu : il est dans Supabase (table <b>${escapeHtml(table)}</b>, id ${escapeHtml(String(row.id))})
    et vous avez déjà reçu le courriel habituel. Ajoutez-le à la main dans Bigin.</p>
    <p><b>Erreur :</b><br><code style="word-break:break-word">${escapeHtml(error)}</code></p>
    <table style="border-collapse:collapse;font-size:13px">${shown}</table></div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM, to: ALERT_EMAIL,
      subject: `Bigin : un formulaire n'a pas été synchronisé (${line(row.email, 80) || table + ' ' + row.id})`,
      html,
    }),
  });
  if (!res.ok) console.error('sync-to-bigin alert email failed:', res.status, await res.text());
}

// ── ENTRY POINT ─────────────────────────────────────────────────────────────

async function retryAll() {
  const { data, error } = await db.rpc('bigin_retry_candidates');
  if (error) throw new Error(`bigin_retry_candidates: ${error.message}`);
  for (const r of (data ?? []) as { tbl: string; id: string }[]) {
    await processRow(r.tbl, r.id).catch((e) => console.error('retry', r.tbl, r.id, e));
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!sameSecret(req.headers.get('x-sync-secret') ?? '', SYNC_SECRET)) {
    return new Response('Unauthorized', { status: 401 });
  }
  if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN) {
    // Rows stay unsynced; the retry job sends them once the secrets are set.
    console.error('sync-to-bigin: Zoho secrets missing');
    return new Response(JSON.stringify({ error: 'not_configured' }), { status: 500 });
  }
  const body = await req.json().catch(() => ({}));

  if (body?.retry === true) {
    background(retryAll());
    return new Response(JSON.stringify({ accepted: 'retry' }), { status: 202 });
  }
  const table = String(body?.table ?? '');
  const id = String(body?.id ?? body?.record?.id ?? '');
  if (!['leads', 'newsletter'].includes(table) || !id) {
    return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400 });
  }
  background(processRow(table, id));
  return new Response(JSON.stringify({ accepted: `${table} ${id}` }), { status: 202 });
});
