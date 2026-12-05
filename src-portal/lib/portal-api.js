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

// ── Admin login (Supabase Auth: email + password, reset by email) ────────

const AUTH_KEY = 'portal-admin-auth'

function storeAuth(out) {
  const auth = {
    access_token: out.access_token,
    refresh_token: out.refresh_token,
    expires_at: Date.now() + (Number(out.expires_in) || 3600) * 1000,
    email: out.user?.email,
  }
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth))
  return auth
}

async function authRequest(grant, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON },
    body: JSON.stringify(body),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok || !out.access_token) throw new PortalError('admin_login_failed', res.status)
  return storeAuth(out)
}

// "Forgot password": Supabase emails a link back to `redirectTo`. The answer is the same
// whether or not the address has an account.
export async function requestPasswordReset(email, redirectTo) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON },
    body: JSON.stringify({ email }),
  })
  if (res.status === 429) throw new PortalError('too_many_emails', 429)
  if (!res.ok && res.status >= 500) throw new PortalError('reset_failed', res.status)
}

// The reset link lands on the admin with the session in the URL fragment:
// #access_token=…&refresh_token=…&expires_in=…&type=recovery (or #error=…&error_description=…).
// Returns 'recovery', an error code, or null; the fragment is removed from the address bar.
export function consumeAuthRedirect() {
  const hash = location.hash.slice(1)
  if (!/(^|&)(access_token|error)=/.test(hash)) return null
  const p = new URLSearchParams(hash)
  history.replaceState(null, '', location.pathname + location.search)
  if (p.get('error')) return p.get('error_code') || 'reset_link_invalid'
  storeAuth({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in') })
  return p.get('type') === 'recovery' ? 'recovery' : null
}

export async function updatePassword(password) {
  const token = await adminToken()
  if (!token) throw new PortalError('admin_login_required', 401)
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON, 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ password }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new PortalError(out.error_code || out.code || 'password_update_failed', res.status, out.msg || out.message)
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
