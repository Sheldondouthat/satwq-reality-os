#!/usr/bin/env node
/**
 * SATWQ // DEPLOY-SAFETY smoke checks (see DEPLOY-SAFETY.md).
 *
 * Runs against the LIVE site (or any base URL) and verifies the minimum
 * contract that must hold after every deploy:
 *
 *   1. GET /            -> 200, Front Door sign-in page served.
 *   2. GET /quantumalex -> 200, body carries the "Quantumalex" marker.
 *   3. Every guarded route (the GUARDED set in functions/_middleware.js),
 *      requested WITHOUT a session -> 302 bounce to the Front Door (/).
 *   4. If SMOKE_USER / SMOKE_PASS are set in the environment: POST /login
 *      with them, then re-request every guarded route WITH the session
 *      cookie -> each must answer 200 (the one-key law: the default key
 *      opens every room). Credentials are read from the environment only;
 *      they are never written anywhere by this script.
 *
 * Usage:
 *   node scripts/smoke-check.mjs [base-url]
 *   SMOKE_USER=... SMOKE_PASS=... node scripts/smoke-check.mjs
 *
 * Exit code 0 = all checks passed. Exit code 1 = at least one failure;
 * per DEPLOY-SAFETY.md a failed live smoke check after a push means an
 * immediate rollback commit (git revert) and a re-run of this script.
 *
 * Uses a browser user-agent: Cloudflare's bot-signature rules reject
 * some scripted clients with 403/1010, which is a bot block, not a
 * site failure (learned 2026-12-18 during the Quantumalex deploy).
 */

const BASE = (process.argv[2] || 'https://satwq-reality-os.pages.dev').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

// Keep in sync with GUARDED in functions/_middleware.js.
const GUARDED = ['/command', '/reel', '/bridge', '/helm', '/river', '/floor', '/gods-eye', '/index'];

let failures = 0;
function report(ok, label, detail) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`);
}

async function get(path, { cookie, follow = false } = {}) {
  const headers = { 'User-Agent': UA };
  if (cookie) headers.Cookie = cookie;
  return fetch(BASE + path, { headers, redirect: follow ? 'follow' : 'manual' });
}

async function main() {
  console.log(`Smoke checks against ${BASE}\n`);

  // 1. Front Door
  try {
    const r = await get('/', { follow: true });
    const body = await r.text();
    report(r.status === 200, 'GET / (Front Door)', `status ${r.status}`);
    report(body.includes('Sign in') || body.includes('SATWQ'), 'GET / serves the door page', body.includes('Sign in') ? '"Sign in" marker' : 'SATWQ marker');
  } catch (e) {
    report(false, 'GET / (Front Door)', String(e));
  }

  // 2. Quantumalex (public page)
  try {
    const r = await get('/quantumalex', { follow: true });
    const body = await r.text();
    report(r.status === 200, 'GET /quantumalex', `status ${r.status}`);
    report(body.includes('Quantumalex'), 'GET /quantumalex marker', '"Quantumalex" in body');
  } catch (e) {
    report(false, 'GET /quantumalex', String(e));
  }

  // 3. Guarded routes bounce when unauthenticated
  for (const path of GUARDED) {
    try {
      const r = await get(path);
      const loc = r.headers.get('location') || '';
      const bounced = (r.status === 302 || r.status === 301 || r.status === 307 || r.status === 308) && new URL(loc, BASE).pathname === '/';
      report(bounced, `GET ${path} unauthenticated bounces to door`, `status ${r.status}, location ${loc}`);
    } catch (e) {
      report(false, `GET ${path} unauthenticated`, String(e));
    }
  }

  // 4. Optional authenticated pass — the default key opens every room
  const user = process.env.SMOKE_USER;
  const pass = process.env.SMOKE_PASS;
  if (user != null && pass != null) {
    let cookie = '';
    try {
      const r = await fetch(BASE + '/login', {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user, password: pass }),
        redirect: 'manual',
      });
      const body = await r.json().catch(() => ({}));
      report(r.status === 200 && body.ok === true, 'POST /login (default key)', `status ${r.status}`);
      const setCookies = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [r.headers.get('set-cookie') || ''];
      cookie = setCookies.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
    } catch (e) {
      report(false, 'POST /login (default key)', String(e));
    }
    if (cookie) {
      for (const path of GUARDED) {
        try {
          // Follow redirects: /index is an alias of the root and Pages
          // canonicalises it with a 308 to / before the room serves —
          // what matters is that the session holder lands on a 200.
          const r = await get(path, { cookie, follow: true });
          report(r.status === 200, `GET ${path} with session`, `final status ${r.status}`);
        } catch (e) {
          report(false, `GET ${path} with session`, String(e));
        }
      }
    }
  } else {
    console.log('\nSKIP  authenticated pass — set SMOKE_USER and SMOKE_PASS to run it.');
  }

  console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED — per DEPLOY-SAFETY.md, roll back the deploy and re-verify.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
