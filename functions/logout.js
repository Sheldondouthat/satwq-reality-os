/**
 * SATWQ // FRONT DOOR — sign out: clear the pass, back to the door.
 */
import { clearSessionHeaders } from './_lib/auth.js';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const headers = new Headers({
    Location: url.origin + '/',
    'Cache-Control': 'no-store',
  });
  clearSessionHeaders(headers);
  return new Response(null, { status: 303, headers });
}
