/**
 * SATWQ // FRONT DOOR — the estate's top page (site root).
 *
 * Pre-login, this page shows ONLY the sign-in and a short generic
 * explanation: no room names, no links, no addresses, no hints about
 * the login set. The hub — every room, one tap each — is rendered by
 * this Function only after the server-side session check passes, so
 * the hub markup is never in a response an unsigned visitor receives.
 *
 * Login set: the unified house set (see ./_lib/credentials.js),
 * verified server-side in ./_lib/auth.js. The same set works at the
 * Circle's gate (POST /login) and on the Karst Atlas.
 */
import {
  verifyLogin,
  makeSession,
  setSessionHeaders,
  sessionFromRequest,
  accountDisplayName,
} from './_lib/auth.js';

const KARST_URL =
  'https://muse.ai/s/giles-county-karst-atlas-qxn6xdvmxlzlzxs/LwzXntbKsVyAdzoTKEKZW2sVWafHysVt1G4czZHpHBg';

const STYLE = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin:0; background:#02040a; color:#e8eef4;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    min-height:100vh; display:flex; flex-direction:column; align-items:center; }
  .wrap { width:min(680px, 92vw); margin:9vh auto 40px; text-align:center; }
  .mark { font-size:15px; letter-spacing:.34em; color:#ffd97a; font-weight:700; }
  h1 { font-size:clamp(30px, 6vw, 46px); margin:14px 0 6px; color:#f6ead2;
    letter-spacing:.03em; line-height:1.1; }
  .sub { color:#9fb6c9; font-size:16px; line-height:1.55; margin:10px auto 0; max-width:34em; }
  form { margin:34px auto 0; text-align:left; background:rgba(255,255,255,.05);
    border:1px solid rgba(255,255,255,.13); border-radius:14px; padding:22px 22px 18px;
    backdrop-filter: blur(10px); }
  label { display:block; font-size:13px; letter-spacing:.14em; color:#c9d9e6;
    text-transform:uppercase; margin:0 0 6px; }
  input { width:100%; padding:12px; font-size:17px; margin:0 0 16px; background:#0a1420;
    color:#e8eef4; border:1px solid #2c4a68; border-radius:9px; font-family:inherit; }
  input:focus-visible { outline:2px solid #ffd97a; outline-offset:1px; }
  button { width:100%; padding:13px; font-size:17px; letter-spacing:.12em; cursor:pointer;
    color:#2a1d04; background:linear-gradient(180deg,#ffe3ae,#eab95e); border:0;
    border-radius:9px; font-family:inherit; font-weight:700; }
  .err { color:#ff9d7a; font-size:14.5px; min-height:20px; margin:0 0 10px; }
  .foot { margin-top:22px; color:#5f7a90; font-size:13px; letter-spacing:.05em; }
  .rooms { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
    gap:12px; margin:30px 0 8px; text-align:left; }
  .room { display:block; text-decoration:none; color:#e8eef4; background:rgba(255,255,255,.05);
    border:1px solid rgba(255,255,255,.13); border-radius:12px; padding:16px; }
  .room:hover, .room:focus-visible { border-color:#ffd97a; outline:none; }
  .room b { display:block; font-size:18px; color:#f6ead2; margin-bottom:5px; letter-spacing:.03em; }
  .room span { font-size:13.5px; color:#9fb6c9; line-height:1.45; }
  .bar { width:100%; }
  .out { display:inline-block; margin-top:18px; color:#9fb6c9; font-size:14px; }
`;

function doorPage(error) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Sign in</title>
<style>${STYLE}</style>
</head>
<body>
  <div class="wrap">
    <div class="mark">SATWQ</div>
    <h1>A private observatory</h1>
    <p class="sub">This is the front door to a small, private corner of the sky —
    a daily wire, a set of instruments, and the rooms behind them. Members
    sign in to continue. If a login was given to you, it works here.</p>
    <form method="POST" action="/">
      <label for="fd-user">Username</label>
      <input id="fd-user" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false">
      <label for="fd-pass">Password</label>
      <input id="fd-pass" name="password" type="password" autocomplete="current-password">
      <p class="err" role="alert">${error || ''}</p>
      <button type="submit">Sign in</button>
    </form>
    <p class="foot">Pembroke, Virginia · the sky refreshes itself</p>
  </div>
</body>
</html>`;
}

function hubPage(displayName) {
  const rooms = [
    ['God&rsquo;s Eye', '/gods-eye', 'The world model — the globe, the layers, the whole sky in one instrument.'],
    ['Command Deck', '/command', 'The estate at a glance: boards, tickers, and the state of everything.'],
    ['The Circle', '/circle', 'The Inner Circle daily wire — the private observatory bulletin.'],
    ['The Bridge', '/bridge', 'Today&rsquo;s brief and what is waiting on a decision.'],
    ['The Helm', '/helm', 'Steering tools and house instruments.'],
    ['The River', '/river', 'The New River at Glen Lyn — gage, flow, and river state.'],
    ['The Floor', '/floor', 'The map floor — charts and ground truth.'],
    ['Karst Atlas', KARST_URL, 'The Giles County Karst Atlas — caves, springs, and sinking creeks.'],
  ];
  const cards = rooms
    .map(
      (r) =>
        `<a class="room" href="${r[1]}"${r[1].startsWith('http') ? ' target="_blank" rel="noopener"' : ''}><b>${r[0]}</b><span>${r[2]}</span></a>`,
    )
    .join('\n      ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SATWQ // Front Door</title>
<style>${STYLE}</style>
</head>
<body>
  <div class="bar" id="door-wall"></div>
  <div class="wrap" style="margin-top:4vh">
    <div class="mark">SATWQ</div>
    <h1>The Front Door</h1>
    <p class="sub">Welcome, ${displayName || 'friend'}. You are through the door. Every room of the estate is one tap
    from here — and the menu at the top of every page leads back.</p>
    <div class="rooms">
      ${cards}
    </div>
    <a class="out" href="/logout">Sign out</a>
    <p class="foot">Pembroke, Virginia · the sky refreshes itself</p>
  </div>
  <script>
    /* The same live ticker wall (and top menu) as every room page.
       It mounts at the top of <body>; move it into the bar slot so
       the hub keeps the estate's one header. */
    (function () {
      var s = document.createElement('script');
      s.src = '/ticker-wall.js';
      s.defer = true;
      s.onload = function () {
        var tw = document.getElementById('tw-root');
        var slot = document.getElementById('door-wall');
        if (tw && slot) slot.appendChild(tw);
      };
      document.head.appendChild(s);
    })();
  </script>
</body>
</html>`;
}

function html(body, status) {
  return new Response(body, {
    status: status || 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestGet(context) {
  const account = await sessionFromRequest(context.request);
  return html(account ? hubPage(accountDisplayName(account)) : doorPage(''));
}

export async function onRequestPost(context) {
  let username = '';
  let password = '';
  try {
    const form = await context.request.formData();
    username = form.get('username') || '';
    password = form.get('password') || '';
  } catch (e) {
    return html(doorPage('That sign-in could not be read. Try again.'), 400);
  }
  const account = await verifyLogin(username, password);
  if (!account) {
    return html(doorPage('That login did not match. Nothing shown.'), 401);
  }
  const token = await makeSession(account);
  const headers = new Headers({ Location: '/', 'Cache-Control': 'no-store' });
  setSessionHeaders(headers, token);
  return new Response(null, { status: 303, headers });
}
