/**
 * SATWQ // FRONT DOOR — POST /login.
 *
 * The username/password door beside the Circle's word gate (and any
 * future gate that wants the house login). Verifies server-side
 * against the unified login set, sets the same session + marker
 * cookies as the Front Door, and answers JSON. Grants the estate-wide
 * pass: a member who signs in here is through the door everywhere.
 */
import { verifyLogin, makeSession, setSessionHeaders } from './_lib/auth.js';

export async function onRequestPost(context) {
  let username = '';
  let password = '';
  const type = context.request.headers.get('Content-Type') || '';
  try {
    if (type.includes('application/json')) {
      const body = await context.request.json();
      username = body.username || '';
      password = body.password || '';
    } else {
      const form = await context.request.formData();
      username = form.get('username') || '';
      password = form.get('password') || '';
    }
  } catch (e) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const account = await verifyLogin(username, password);
  if (!account) return Response.json({ ok: false }, { status: 401 });
  const token = await makeSession(account);
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  setSessionHeaders(headers, token);
  return Response.json({ ok: true }, { headers });
}
