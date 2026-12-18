/**
 * SATWQ // FRONT DOOR — server-side auth helpers (Pages Functions only).
 *
 * The login CHECK is genuinely server-side: credentials are verified
 * here, in the Function, against the SHA-256 digests in
 * ./credentials.js — the same digests and the same normalization the
 * Karst Atlas gate uses (username trimmed + uppercased, password
 * verbatim). Nothing about the accounts is ever sent to a browser.
 *
 * A successful login mints a signed session cookie:
 *   satwq-pass  httpOnly — the real pass; verified here on every
 *               guarded request (HMAC-SHA256 over the payload, keyed
 *               with server-side digest material that never ships to
 *               clients).
 *   satwq-door  JS-readable marker (=1) — a courtesy flag the room
 *               pages' client guard reads. It grants nothing by
 *               itself; the server check above is the lock.
 */
import { ACCOUNTS } from './credentials.js';

export const SESSION_COOKIE = 'satwq-pass';
export const MARKER_COOKIE = 'satwq-door';
const SESSION_DAYS = 30;

const enc = new TextEncoder();

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verify a username/password pair against the unified login set.
 * Returns the account id label, or null. Username normalization matches
 * the Karst gate exactly: trim, then uppercase. The password is hashed
 * verbatim (no trim, no case change). A blank username is a real
 * account in the set, not an error.
 */
export async function verifyLogin(username, password) {
  const u = String(username == null ? '' : username).trim().toUpperCase();
  const p = String(password == null ? '' : password);
  const [uh, ph, phFold] = await Promise.all([
    sha256hex(u),
    sha256hex(p),
    sha256hex(p.toLowerCase()),
  ]);
  for (const acct of ACCOUNTS) {
    if (!timingSafeEqual(uh, acct.u)) continue;
    if (timingSafeEqual(ph, acct.p)) return acct.id;
    // Accounts flagged pFold (only letmein, added 2026-12-18 on
    // Sheldon's order) match the password case-insensitively: their
    // stored digest is of the lowercased password, so any
    // capitalisation of the right word signs in. Unflagged accounts
    // never take this branch — their passwords stay verbatim.
    if (acct.pFold && timingSafeEqual(phFold, acct.p)) return acct.id;
  }
  return null;
}

/** Display name for an account id (the hub greets by it), or null. */
export function accountDisplayName(accountId) {
  const acct = ACCOUNTS.find((a) => a.id === accountId);
  return acct ? acct.name : null;
}

// ------------------------------------------------------------ sessions
let hmacKey = null;
async function getKey() {
  if (!hmacKey) {
    const material = ACCOUNTS.map((a) => a.p).join(':');
    hmacKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(material),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign', 'verify'],
    );
  }
  return hmacKey;
}

function b64url(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

export async function makeSession(accountId) {
  const payload = JSON.stringify({
    u: accountId,
    exp: Date.now() + SESSION_DAYS * 24 * 3600 * 1000,
  });
  const payloadB64 = b64url(enc.encode(payload));
  const sig = await crypto.subtle.sign(
    'HMAC',
    await getKey(),
    enc.encode(payloadB64),
  );
  return payloadB64 + '.' + b64url(sig);
}

/** Returns the account id for a valid, unexpired session token, else null. */
export async function verifySession(token) {
  try {
    if (!token || typeof token !== 'string') return null;
    const dot = token.lastIndexOf('.');
    if (dot < 1) return null;
    const payloadB64 = token.slice(0, dot);
    const sig = b64urlDecode(token.slice(dot + 1));
    const ok = await crypto.subtle.verify(
      'HMAC',
      await getKey(),
      sig,
      enc.encode(payloadB64),
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(payloadB64)));
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now())
      return null;
    if (!ACCOUNTS.some((a) => a.id === payload.u)) return null;
    return payload.u;
  } catch (e) {
    return null;
  }
}

// ------------------------------------------------------------ cookies
export function parseCookies(request) {
  const out = {};
  const header = request.headers.get('Cookie') || '';
  header.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  });
  return out;
}

export async function sessionFromRequest(request) {
  const cookies = parseCookies(request);
  return verifySession(cookies[SESSION_COOKIE]);
}

function cookieAttrs(maxAge) {
  return (
    '; Path=/; Max-Age=' +
    maxAge +
    '; Secure; SameSite=Lax'
  );
}

export function setSessionHeaders(headers, token) {
  headers.append(
    'Set-Cookie',
    SESSION_COOKIE +
      '=' +
      token +
      cookieAttrs(SESSION_DAYS * 24 * 3600) +
      '; HttpOnly',
  );
  headers.append(
    'Set-Cookie',
    MARKER_COOKIE + '=1' + cookieAttrs(SESSION_DAYS * 24 * 3600),
  );
}

export function clearSessionHeaders(headers) {
  headers.append('Set-Cookie', SESSION_COOKIE + '=' + cookieAttrs(0) + '; HttpOnly');
  headers.append('Set-Cookie', MARKER_COOKIE + '=' + cookieAttrs(0));
}
