/**
 * SATWQ // FRONT DOOR — God's Eye lives at /gods-eye, behind the door.
 *
 * The app shell's static file still sits at /index.html (the edge
 * guard bounces direct arrivals there), but the room's address is
 * /gods-eye: this Function serves the shell from the asset store.
 * The app's own assets are referenced by absolute path, so the shell
 * runs identically from here. The routing-law middleware has already
 * verified the visitor's pass before this runs.
 */
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  if (context.env && context.env.ASSETS) {
    return context.env.ASSETS.fetch(new URL('/index.html', url.origin));
  }
  return Response.redirect(url.origin + '/', 302);
}
