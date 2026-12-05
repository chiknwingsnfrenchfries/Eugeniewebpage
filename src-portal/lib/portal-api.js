// Calls to the `client-portal` Supabase Edge Function and to Supabase Auth (admin login).
import { SUPABASE_URL, SUPABASE_ANON } from '../../src/lib/supabase.js'

export const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/client-portal`

export class PortalError extends Error {
  constructor(code, status, detail) {
    super(code)
    this.code = code
    this.status = status
    this.detail = detail
  }
}

export async function callPortal(action, payload = {}, accessToken) {
  let res
  try {
    res = await fetch(FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON,
        ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ action, ...payload }),
    })
  } catch {
    throw new PortalError('network', 0)
  }
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new PortalError(out.error || 'server_error', res.status, out.detail)
  return out
}

// ── Admin login (Supabase Auth, email + password) ─────────────────────────

const AUTH_KEY = 'portal-admin-auth'

async function authRequest(grant, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON },
    body: JSON.stringify(body),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok || !out.access_token) throw new PortalError('admin_login_failed', res.status)
  const auth = {
    access_token: out.access_token,
    refresh_token: out.refresh_token,
    expires_at: Date.now() + (out.expires_in ?? 3600) * 1000,
    email: out.user?.email,
  }
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth))
  return auth
}

export const adminSignIn = (email, password) => authRequest('password', { email, password })

export function adminSignOut() {
  const auth = readAuth()
  localStorage.removeItem(AUTH_KEY)
  if (auth) {
    fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: { 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${auth.access_token}` },
    }).catch(() => {})
  }
}

function readAuth() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null') } catch { return null }
}

// A valid access token, refreshed when it is about to expire; null when logged out.
export async function adminToken() {
  const auth = readAuth()
  if (!auth) return null
  if (auth.expires_at > Date.now() + 60_000) return auth.access_token
  try {
    return (await authRequest('refresh_token', { refresh_token: auth.refresh_token })).access_token
  } catch {
    localStorage.removeItem(AUTH_KEY)
    return null
  }
}

export async function callAdmin(action, payload = {}) {
  const token = await adminToken()
  if (!token) throw new PortalError('admin_login_required', 401)
  return callPortal(action, payload, token)
}

// Upload straight to the private bucket with the signed URL the function made.
// Same request shape as supabase-js uploadToSignedUrl.
export async function uploadToSignedUrl(url, file) {
  const form = new FormData()
  form.append('cacheControl', '3600')
  form.append('', file)
  const res = await fetch(url, { method: 'PUT', headers: { 'apikey': SUPABASE_ANON, 'x-upsert': 'false' }, body: form })
  if (!res.ok) throw new PortalError('upload_failed', res.status, await res.text().catch(() => ''))
}
