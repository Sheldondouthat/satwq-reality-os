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
  .wide { width:min(1180px, 94vw); margin:3vh auto 40px; }
  .daily { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
    gap:12px; margin:26px 0 4px; text-align:left; }
  .dcard { background:linear-gradient(180deg, rgba(255,217,122,.10), rgba(255,255,255,.04));
    border:1px solid rgba(255,217,122,.35); border-radius:12px; padding:14px 16px; }
  .dcard b { display:block; font-size:12px; letter-spacing:.22em; color:#ffd97a;
    text-transform:uppercase; margin-bottom:6px; }
  .dcard .big { font-size:21px; color:#f6ead2; line-height:1.25; }
  .dcard span { display:block; font-size:13.5px; color:#9fb6c9; margin-top:5px; line-height:1.45; }
  .dcard a { color:#ffd97a; }
  .hall { margin:26px 0 0; text-align:left; border:1px solid rgba(255,255,255,.13);
    border-radius:14px; background:rgba(255,255,255,.03); overflow:hidden; }
  .hall-head { display:flex; align-items:center; gap:10px; flex-wrap:wrap;
    padding:13px 16px; background:rgba(255,255,255,.05); }
  .hall-head h3 { margin:0; font-size:16px; letter-spacing:.14em; color:#f6ead2;
    text-transform:uppercase; flex:1 1 auto; }
  .hall-head .cnt { font-size:12.5px; color:#9fb6c9; letter-spacing:.08em; }
  .hbtn { width:auto; padding:6px 12px; font-size:12.5px; letter-spacing:.1em;
    border-radius:7px; background:#0a1420; color:#c9d9e6; border:1px solid #2c4a68;
    font-weight:600; cursor:pointer; }
  .hbtn:hover, .hbtn:focus-visible { border-color:#ffd97a; color:#ffd97a; outline:none; }
  .clist { display:grid; grid-template-columns:repeat(auto-fill,minmax(250px,1fr));
    gap:10px; padding:14px 16px 16px; }
  .clist.capped .ch:nth-child(n+7) { display:none; }
  .clist.open { max-height:62vh; overflow-y:auto; }
  .hall.min .clist { display:none; }
  .ch { display:block; text-decoration:none; color:#e8eef4; background:rgba(255,255,255,.04);
    border:1px solid rgba(255,255,255,.11); border-radius:11px; padding:12px 13px; }
  a.ch:hover, a.ch:focus-visible { border-color:#ffd97a; outline:none; }
  .ch b { display:block; font-size:15.5px; color:#f6ead2; margin-bottom:4px; line-height:1.3; }
  .ch span { font-size:13px; color:#9fb6c9; line-height:1.45; display:block; }
  .chips { display:flex; gap:6px; margin:0 0 7px; flex-wrap:wrap; }
  .chip { font-size:10.5px; letter-spacing:.14em; padding:2.5px 8px; border-radius:20px;
    border:1px solid #2c4a68; color:#c9d9e6; text-transform:uppercase; }
  .chip.live { border-color:#2e7d4f; color:#8fe3ae; }
  .chip.building { border-color:#a97b1e; color:#ffd97a; }
  .chip.gap { border-color:#a33b3b; color:#ff9d7a; }
  .chip.sealed { border-color:#7a4fa3; color:#d3a6ff; }
  .chip.capability { border-color:#3f6ea3; color:#a6ccff; }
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

/* TOTALITY — THE AKASHIC RECORDS (top page spec v1, Dec 15, 2026;
   ~/workspace/totality-akashic/TOP-PAGE-SPEC.md). Every chamber from the
   spec, status mapped EXISTS→LIVE · PARTIAL→BUILDING · GAP→GAP, tier
   PUBLIC / CAPABILITY / SEALED. A chamber carries a link ONLY where a
   real page exists today — no invented addresses. Chambers whose public
   face is not on this host yet show their status honestly; their mini
   pages are a later pass (see the Gap Ledger, Hall 10). */
const K = KARST_URL;
const HALLS = [
  ['Hall 0 — The Live Board', 'the watch floor', [
    ['The Ticker Wall', 'Every live lane — weather, river, quakes, markets, contests — dated, timestamped, clickable.', 'LIVE', 'PUBLIC', '/command'],
    ['The Board', 'Chain day: what is running, what is blocked, what is waiting on the owner\u2019s hands.', 'LIVE', 'PUBLIC', '/bridge'],
    ['The Fireside', 'The day\u2019s closing verdict.', 'LIVE', 'PUBLIC', '/bridge'],
  ]],
  ['Hall 1 — The Record Itself', 'the Akashic core', [
    ['Timeline of Everything', 'SydAgiTaskWeaverQ \u2192 Project Odyssey \u2192 QSE \u2192 SATWQ \u2192 shs \u2192 Totality, one dated scroll. Lineage recorded; assembly in progress.', 'BUILDING', 'PUBLIC', null],
    ['The Proof Wall', 'Every load-bearing claim with its runnable reproduction, falsifier, and freshness date. The headline number is always the discounted one.', 'LIVE', 'PUBLIC', null],
    ['The Claims Register (Master)', 'The estate-wide claims ledger, SEAL-graded.', 'LIVE', 'PUBLIC', null],
    ['The Graveyard', 'Dead lanes, failed claims, killed ideas — each with its cause of death.', 'BUILDING', 'PUBLIC', null],
    ['Error & Lesson Ledger', 'Root causes, class fixes, never made twice. The public digest is still a gap — see Hall 10.', 'BUILDING', 'PUBLIC', null],
  ]],
  ['Hall 2 — Systems & Machines', 'the Batcave', [
    ['God\u2019s Eye / Reality OS', 'The one world model — live domes, webcams, the whole sky in one instrument.', 'LIVE', 'PUBLIC', '/gods-eye'],
    ['SATWQ — Capability Card', 'What the system is and does. Verified results only; methods sealed, always.', 'LIVE', 'CAPABILITY', '/command'],
    ['The Sovereign Stack', 'The proprietary agent platform, shown at capability level.', 'LIVE', 'CAPABILITY', null],
    ['Jarvis Front', 'The voice-first command face.', 'LIVE', 'PUBLIC', null],
    ['The 300 Agent Pool + Leverage Pool', 'The specialist bench — hundreds of named workers, one weaver.', 'LIVE', 'CAPABILITY', null],
    ['The Mind System', 'Dashboards and the memory architecture, public face.', 'LIVE', 'PUBLIC', null],
    ['SATWQ Eye — 100 Ideas', 'The interface build-out: one hundred interface ideas, built and graded.', 'LIVE', 'PUBLIC', null],
    ['The Bridge', 'Remote access to the house machines, sealed with a hybrid post-quantum handshake. v2 live.', 'LIVE', 'CAPABILITY', null],
    ['The Phone Portal (PortalEye)', 'The phone as a sensor and action surface.', 'LIVE', 'CAPABILITY', null],
    ['Quest XR Front Door', 'The headset as the front door. Sideload test pending.', 'LIVE', 'PUBLIC', null],
    ['S21 Teardown & Sensor Atlas', 'Hardware teardown, novel reuse, and the sensor repurposing atlas.', 'LIVE', 'PUBLIC', null],
    ['Body Totality', 'The unified 230-tool open-source catalog.', 'LIVE', 'PUBLIC', null],
    ['The Washer Twin', 'A 1:1 3D digital twin, built to print.', 'LIVE', 'PUBLIC', null],
    ['FreeToken / Local Models', 'Big models on small VRAM — the Envy lab. The public lab page is a gap — see Hall 10.', 'BUILDING', 'PUBLIC', null],
    ['The Mesh', 'Iroh peer-to-peer networking — dial by key, no center. The public chamber is a gap — see Hall 10.', 'BUILDING', 'CAPABILITY', null],
  ]],
  ['Hall 3 — Science & Experiments', 'Strange\u2019s laboratory', [
    ['The Quantum Core (QSE)', 'Superposition, entanglement swapping, amulet-style virtual quantum-classical work. Method recorded; shown at capability level.', 'LIVE', 'CAPABILITY', null],
    ['Secret Physics', 'The uncatalogued-physics hunt. Claims tagged SPECULATIVE until proven.', 'LIVE', 'PUBLIC', null],
    ['Millennium Watch', 'Navier\u2013Stokes is target #1; P vs NP rides scout lane only. This chamber shows the standard, never an early claim.', 'LIVE', 'PUBLIC', null],
    ['UNRAVELING', 'The mega-simulation volumes — 10 territories, 80 workers, 160 sims.', 'LIVE', 'PUBLIC', null],
    ['Esoteric Sims', 'The seven esoteric simulation waves.', 'LIVE', 'PUBLIC', null],
    ['The Prediction Desk', 'Daily scorecard and forecasting tournaments. Discounted scores only — never the raw number.', 'LIVE', 'PUBLIC', '/command'],
    ['The Truth Seeker Engine', 'The AI-wave investigation.', 'LIVE', 'PUBLIC', null],
    ['The Ceiling Surveys', 'Audacious-ceiling research v1 + v2: where the field\u2019s frontier is, and where this estate stands past it.', 'LIVE', 'PUBLIC', null],
    ['Patents & Novel Uses', 'Patent research and the novel-use atlas.', 'LIVE', 'PUBLIC', null],
    ['Earth Science Letters', 'King Tides & Raspberry Shake; Drought, Planets, Pollen; Sharks, Lakes & Runways; the Honest Estate.', 'LIVE', 'PUBLIC', null],
    ['Geomag & Field Data', 'The geomagnetic full-suite runs. Logs exist; the public digest is partial.', 'BUILDING', 'PUBLIC', null],
  ]],
  ['Hall 4 — Earth & Home Ground', 'the map room', [
    ['The Giles County Karst Atlas', 'The map itself — caves, springs, and sinking creeks of Giles County.', 'LIVE', 'PUBLIC', K],
    ['The Earth Files', 'The declassified & public-records library: government files from every agency, each broken down in plain English, opening the real file on its official host. Standalone page is next pass.', 'BUILDING', 'PUBLIC', K],
    ['River Ops', 'New River gauges and hydrology — the river is citizen #1.', 'LIVE', 'PUBLIC', '/river'],
    ['Geodesy & Conversions', 'CRS/datum discipline — the measurement backbone. The public chamber is a gap — see Hall 10.', 'BUILDING', 'PUBLIC', null],
  ]],
  ['Hall 5 — Lore & Mystery', 'the restricted stacks', [
    ['Lore, Mystery & Conspiracy', 'Karma, signs, cryptids, county legends, declassification culture — presented as claims, tagged by proof level, never asserted.', 'LIVE', 'PUBLIC', K],
    ['The Meme Lab', 'Original memes, the audience atlas, the humor engine.', 'LIVE', 'PUBLIC', null],
    ['Just a Sign', 'The signs research line.', 'LIVE', 'PUBLIC', null],
  ]],
  ['Hall 6 — Money & Making', 'the vault proper', [
    ['The Forge', 'Sheldonverse / MIDAS products — live on Payhip.', 'LIVE', 'PUBLIC', 'https://payhip.com/Sheldonverse'],
    ['Machine-Driven Income Lanes', 'The graded report — lanes graded agent-first: the machine does the work or the lane does not count.', 'LIVE', 'PUBLIC', null],
    ['The Flip Engine', 'Zero-to-revenue, run as an engine, not a hope.', 'LIVE', 'PUBLIC', null],
    ['The Trading Desk', 'Crypto arbitrage paper-trading, survival-first bankroll law, crueler simulations.', 'LIVE', 'PUBLIC', null],
    ['The Bitcoin Atlas', 'A 17-year history atlas, plus youth-trend product research.', 'LIVE', 'PUBLIC', null],
    ['Contests & Challenges', 'Cascade Greenlight (Signal from Europa / What the River Keeps), NOURISH (Flare & Fuel), the Mozilla LOI, and the prize lanes open now.', 'LIVE', 'PUBLIC', '/bridge'],
    ['MONOLITH', 'Market & audio briefs.', 'LIVE', 'PUBLIC', null],
    ['The Meta', 'The paid-reports market research.', 'LIVE', 'PUBLIC', null],
    ['The Tool Economy Gap Hunt', 'What to build next, from the gaps in a 146,000-product market.', 'LIVE', 'PUBLIC', null],
  ]],
  ['Hall 7 — Community & Service', 'the public good wing', [
    ['The Unclaimed Property Campaign', 'Free Giles County searches — money found for neighbors. Counts public, names never.', 'LIVE', 'PUBLIC', null],
    ['The Money Hunt Lanes', 'Unclaimed property and claim campaigns, eligibility-verified before anything is filed.', 'LIVE', 'PUBLIC', null],
  ]],
  ['Hall 8 — Craft & Media', 'the scriptorium', [
    ['The Books', 'The UNRAVELING volumes, Signal from Europa, What the River Keeps. Entries exist; manuscripts in progress.', 'BUILDING', 'PUBLIC', null],
    ['The Video Lane', 'Faceless sleep videos and the audio catalog — the Cryptic Virginia lane.', 'LIVE', 'PUBLIC', null],
    ['The Audio Shelf', 'Voice work, podcasts, spoken editions.', 'LIVE', 'PUBLIC', null],
    ['Craft Mastery', '72 crafts — best practices and starter maps.', 'LIVE', 'PUBLIC', null],
    ['More Human', 'The 437-item catalogue of what makes an agent more human — tiers live as standing behavior.', 'LIVE', 'PUBLIC', null],
    ['Likeness Research', 'What it takes to draw a likeness accurately. Craft findings only — anchors and personal imagery are never published.', 'LIVE', 'SEALED', null],
  ]],
  ['Hall 9 — Investigations', 'the precog wall', [
    ['The Claims Proving Ground', 'Test-all-my-claims — original vs augmented results kept separate, always.', 'LIVE', 'PUBLIC', null],
    ['The Enforcement Investigation', 'The OpenAI enforcement dossier.', 'LIVE', 'PUBLIC', null],
    ['Workplace Evidence Method', 'The investigation method is public, at capability level. The case itself stays sealed.', 'BUILDING', 'SEALED', null],
  ]],
  ['Hall 10 — The Gap Ledger', 'Pandora\u2019s other half', [
    ['What the Page Reveals', 'Every gap above, converted into a build queue: the FreeToken lab page \u00b7 the Mesh chamber \u00b7 the Geodesy chamber \u00b7 the Error Ledger public digest \u00b7 the River Ops public chamber \u00b7 the standalone Earth Files page \u00b7 chamber mini pages \u00b7 the feed-river digest store. The gaps are not failures — they are the work list.', 'LIVE', 'PUBLIC', null],
  ]],
];

function etToday() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(new Date());
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return { y: g('year'), m: g('month'), d: g('day') };
}

function dailyCards() {
  const { y, m, d } = etToday();
  const now = Date.UTC(y, m - 1, d);
  let xmas = Date.UTC(y, 11, 25);
  if (now > xmas) xmas = Date.UTC(y + 1, 11, 25);
  const days = Math.round((xmas - now) / 86400000);
  const start = Date.UTC(y, 0, 0);
  const doy = Math.floor((now - start) / 86400000);
  const flat = HALLS.flatMap((h) => h[2]);
  const chamber = flat[doy % flat.length];
  const xmasLine = days === 0 ? 'Christmas Day — today.' : days === 1 ? '1 day to Christmas.' : `${days} days to Christmas.`;
  return `
    <div class="daily">
      <div class="dcard"><b>Countdown</b><div class="big">${xmasLine}</div><span>Season: Christmas. The estate dresses for the season; the countdown is the current card.</span></div>
      <div class="dcard"><b>Chamber of the Day</b><div class="big">${chamber[0]}</div><span>${chamber[1]}</span></div>
      <div class="dcard"><b>Files Spotlight</b><div class="big">The Earth Files</div><span>Government files from every agency, broken down in plain English — the library lives in the <a href="${K}" target="_blank" rel="noopener">Karst Atlas</a> while its standalone page is built.</span></div>
    </div>`;
}

function hallHtml(hall, idx) {
  const [title, sub, chambers] = hall;
  const cards = chambers
    .map((c) => {
      const [name, verdict, status, tier, link] = c;
      const chips = `<div class="chips"><span class="chip ${status.toLowerCase()}">${status}</span><span class="chip ${tier.toLowerCase()}">${tier}</span></div>`;
      const inner = `${chips}<b>${name}</b><span>${verdict}</span>`;
      return link
        ? `<a class="ch" href="${link}"${link.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${inner}</a>`
        : `<div class="ch">${inner}</div>`;
    })
    .join('\n        ');
  const capped = chambers.length > 6 ? ' capped' : '';
  return `
    <section class="hall" id="hall-${idx}">
      <div class="hall-head">
        <h3>${title}</h3>
        <span class="cnt">${sub} \u00b7 ${chambers.length} chamber${chambers.length === 1 ? '' : 's'}</span>
        ${chambers.length > 6 ? '<button class="hbtn" type="button" data-act="expand">Expand \u2014 show all</button>' : ''}
        <button class="hbtn" type="button" data-act="min">Minimize</button>
      </div>
      <div class="clist${capped}">
        ${cards}
      </div>
    </section>`;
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
  const halls = HALLS.map((h, i) => hallHtml(h, i)).join('');
  const total = HALLS.reduce((n, h) => n + h[2].length, 0);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>TOTALITY — The Akashic Records</title>
<style>${STYLE}</style>
</head>
<body>
  <div class="bar" id="door-wall"></div>
  <div class="wrap wide">
    <div class="mark">SATWQ</div>
    <h1>TOTALITY</h1>
    <p class="sub">Welcome, ${displayName || 'friend'}. You are through the door. Below is the Akashic
    Record of the estate — ${total} chambers in ${HALLS.length} halls: every project, experiment, and research
    line under the Totality umbrella, tiered by sensitivity. Nothing personal is ever shelved here.</p>
    <div class="rooms">
      ${cards}
    </div>
    ${dailyCards()}
    ${halls}
    <a class="out" href="/logout">Sign out</a>
    <p class="foot">Pembroke, Virginia · the sky refreshes itself</p>
  </div>
  <script>
    /* Chamber card law: every hall minimizes; long halls expand to show
       the whole list (expanded view scrolls). Choices persist on-device. */
    (function () {
      var KEY = 'satwq.totality.v1';
      var store = {};
      try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { store = {}; }
      function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
      document.querySelectorAll('.hall').forEach(function (hall) {
        var id = hall.id, list = hall.querySelector('.clist');
        var state = store[id] || {};
        if (state.open && list) list.classList.add('open');
        if (state.min) hall.classList.add('min');
        hall.querySelectorAll('.hbtn').forEach(function (btn) {
          if (btn.dataset.act === 'expand' && state.open) btn.textContent = 'Collapse list';
          if (btn.dataset.act === 'min' && state.min) btn.textContent = 'Restore';
          btn.addEventListener('click', function () {
            var s = store[id] || (store[id] = {});
            if (btn.dataset.act === 'expand' && list) {
              var open = list.classList.toggle('open');
              list.classList.toggle('capped', !open);
              s.open = open;
              btn.textContent = open ? 'Collapse list' : 'Expand \u2014 show all';
            }
            if (btn.dataset.act === 'min') {
              var min = hall.classList.toggle('min');
              s.min = min;
              btn.textContent = min ? 'Restore' : 'Minimize';
            }
            save();
          });
        });
      });
    })();
  </script>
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
