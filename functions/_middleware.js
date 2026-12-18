/**
 * SATWQ // FRONT DOOR — routing-law guard (Pages middleware).
 *
 * Sheldon's routing law (2026-12-15): typing a sub-page's address is
 * not enough to reach it — everything routes through the Front Door.
 * This middleware runs at the edge, before the static asset is served:
 * a request for a room page without a valid signed session cookie is
 * bounced to the Front Door (/) with a 302. The check is the same
 * server-side session verification as the login itself.
 *
 * The Circle is deliberately NOT in the guarded set: it keeps its own
 * long-standing gate (the abracadabra word gate, now with the house
 * username/password login beside it), and a visitor carrying the door
 * pass is waved through that gate automatically. Room CONTENT pages
 * without a gate of their own are all guarded here.
 *
 * Honesty note (standing, accepted by Sheldon): this is a strong lock
 * on the room pages themselves, enforced at the edge. Data endpoints
 * and media assets stay as reachable as they have always been — a
 * determined source-diver was never the threat model; the casual
 * direct link was.
 */
import { sessionFromRequest } from './_lib/auth.js';

const GUARDED = new Set([
  '/command',
  '/reel',
  '/bridge',
  '/helm',
  '/river',
  '/floor',
  '/gods-eye',
  '/index',
]);

function normalize(pathname) {
  let p = pathname;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  if (p.endsWith('.html')) p = p.slice(0, -5);
  return p;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = normalize(url.pathname);
  if (!GUARDED.has(path)) return context.next();
  const account = await sessionFromRequest(context.request);
  if (account) return context.next();
  return Response.redirect(url.origin + '/', 302);
}
