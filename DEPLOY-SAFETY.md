# SATWQ // DEPLOY-SAFETY LAW

**Standing order (Sheldon, 2026-12-18): no update may ever bring the site
down.** This protocol is binding on every change pushed to `main` of
`Sheldondouthat/satwq-reality-os` (live at
https://satwq-reality-os.pages.dev).

## Why the site survives a bad push by design

Cloudflare Pages deploys from this repo are **atomic**: a push triggers a
fresh build, and the new build is only published when the build succeeds.
If the build fails, Pages keeps serving the previous successful
deployment — the live site never serves a half-built state. (Repo
evidence: `PAGES_PORT.md` — the site is a Git-connected Pages project,
build command `vite build`, output `dist/`; `public/` is copied through
by Vite.) Atomicity covers *build* failures. It does **not** cover a
build that succeeds but behaves wrong at runtime — that is what the
checks below exist to catch, fast, with rollback ready.

## The protocol

### 1. Before any push — the local build must pass

```sh
npm run build        # vite build; must exit 0
```

A change that does not build locally does not get pushed. Ever. There is
no "push it and see what Pages does."

### 2. Redirect rules are guilty until proven innocent

**No new `_redirects` rewrite (200) rules without a live loop test.**

Origin incident (2026-12-18, Quantumalex deploy): two `_redirects`
200-rewrite rules added for `/quantumalex` as pretty-URL insurance
interacted with Pages' own pretty-URL canonicalisation and produced a
**308 self-redirect loop** — the page went down for ~10 minutes until the
rules were removed (fix commit `b95cb88d`). Pages already serves
`public/<name>.html` at `/<name>` natively; rewrites for that are not
just unnecessary, they are dangerous.

Rule: any change to `public/_redirects` requires, after deploy, an
explicit loop test — `curl -sIL <affected-url>` must terminate at a 200
in at most a handful of hops. If it loops or chains oddly, revert first,
investigate second.

### 3. After every push — smoke checks, no exceptions

Wait for the Pages build to publish, then run:

```sh
node scripts/smoke-check.mjs
# and, for any change touching auth, the middleware, or the login set:
SMOKE_USER=<default-key-user> SMOKE_PASS=<default-key-password> \
  node scripts/smoke-check.mjs
```

The script verifies, against the live site:

1. `GET /` → 200, Front Door sign-in page served.
2. `GET /quantumalex` → 200 with the Quantumalex marker in the body.
3. Every guarded route (`/command /bridge /helm /river /floor
   /gods-eye /index` — the `GUARDED` set in `functions/_middleware.js`)
   requested **without** a session → 302 bounce to the Front Door.
4. With the default-key session (when credentials are supplied): every
   guarded route → 200. The default key opens every room (one-key law).

Keep the script's `GUARDED` list in sync with the middleware whenever
either changes.

Practical note: the script sends a browser user-agent on purpose.
Cloudflare bot-signature rules reject some scripted clients with
403 error 1010 — that is a bot block, not a site failure (learned
2026-12-18).

### 4. On any smoke-check failure — rollback first

1. Immediately revert the offending deploy:
   `git revert --no-edit <deploy-commit>` and push. (Revert, not
   reset/force-push: `main` history stays honest and Pages republishes
   the last known-good state.)
2. Re-run the smoke checks and confirm the site is back to green.
3. Only then investigate the failed change, locally, on a branch or
   working tree — never by pushing experiments at the live site.

### 5. Scope discipline

- One logical change per deploy where practical; unrelated changes do
  not ride along (an unrelated dirty file in the working tree is left
  uncommitted, not swept into the deploy commit).
- Changes to `functions/`, `public/_redirects`, `public/_routes.json`,
  or the login set (`functions/_lib/`) are **high-risk surfaces**: they
  get the full authenticated smoke pass, every time.

## The courtesy-gate doctrine (context for the checks above)

These portals are public by intent (Sheldon, 2026-12-18). The gates are
courtesy / aesthetic locks — they *look* guarded; they are not the
site's real security boundary, and nothing proprietary or personal is
protected by them. The universal default key is the `letmein` account
(username and password both case-insensitive — see
`functions/_lib/credentials.js`). The sign-in form stays in place and
keeps its guarded look; what the smoke checks protect is that the door
*works*: strangers bounce, the key opens every room.
