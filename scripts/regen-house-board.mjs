#!/usr/bin/env node
/**
 * Regenerate public/house-board.json — the shared backbone mirror that the
 * God's Eye /command surface (public/command.html) renders — from the house
 * source of truth for THE BOARD: the nightly dashboard's board state at
 *   ~/workspace/goals/daily-ops-brief/hidden_files/board-state.json
 *
 * Only the `board` section is owned by board-state.json. Every other section
 * (contests, devices, estate, news, quantumAlert) is carried through
 * byte-for-byte from the existing house-board.json, so the shape /command
 * consumes never changes: top level {generatedAt, generator, sections,
 * version}; each section {asOf, source, staleAfterHours, title, ...};
 * board.tickers is an array of {key, value, note}.
 *
 * Ticker order is stable: keys keep the order they already have in
 * house-board.json; keys new in board-state.json append at the end; keys
 * absent from board-state.json are dropped (the dashboard removed them).
 *
 * ANY failure (missing/unparseable input, missing consumed field) exits
 * non-zero BEFORE house-board.json is touched, so the last good mirror
 * stays live and its panels band STALE on their own budgets, by design.
 *
 * Usage:
 *   node scripts/regen-house-board.mjs [board-state.json path]
 * The board-state path may also be set via HOUSE_BOARD_STATE env var.
 * Default: ~/workspace/goals/daily-ops-brief/hidden_files/board-state.json
 *
 * Intended carrier: run on the daily publish cycle right after the nightly
 * dashboard updates board-state.json (the bridge-page-refresh flow is the
 * natural carrier — see ~/workspace/chair/TOTALITY-LIVE-OVERHAUL-2026-12-08.md).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR_PATH = path.join(REPO_ROOT, 'public', 'house-board.json');
const DEFAULT_STATE = path.join(
  homedir(),
  'workspace/goals/daily-ops-brief/hidden_files/board-state.json',
);
const STATE_PATH =
  process.argv[2] || process.env.HOUSE_BOARD_STATE || DEFAULT_STATE;

function fail(message) {
  console.error(`regen-house-board: ${message}`);
  process.exit(1);
}

function readJson(file, label) {
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (error) {
    fail(`cannot read ${label} at ${file}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    fail(`${label} at ${file} is not valid JSON: ${error.message}`);
  }
}

/** Current time in America/New_York as an ISO string with its UTC offset. */
function nowEasternIso() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'longOffset',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  const offset = get('timeZoneName').replace('GMT', '') || '+00:00';
  return (
    `${get('year')}-${get('month')}-${get('day')}` +
    `T${get('hour')}:${get('minute')}:${get('second')}${offset}`
  );
}

const state = readJson(STATE_PATH, 'board-state');
const mirror = readJson(MIRROR_PATH, 'house-board mirror');

if (!state || typeof state !== 'object' || !state.tickers) {
  fail('board-state has no tickers object — refusing to regenerate');
}
if (!mirror || typeof mirror !== 'object' || !mirror.sections?.board) {
  fail('existing house-board.json has no sections.board — refusing to regenerate');
}

const previousOrder = (mirror.sections.board.tickers || []).map((t) => t.key);
const stateKeys = Object.keys(state.tickers);
const orderedKeys = [
  ...previousOrder.filter((key) => stateKeys.includes(key)),
  ...stateKeys.filter((key) => !previousOrder.includes(key)),
];

const tickers = orderedKeys.map((key) => {
  const t = state.tickers[key] || {};
  if (typeof t.value !== 'string' || typeof t.note !== 'string') {
    fail(`ticker ${key} in board-state lacks a string value/note`);
  }
  return { key, note: t.note, value: t.value };
});

const board = {
  ...mirror.sections.board,
  asOf: typeof state.date === 'string' ? state.date : mirror.sections.board.asOf,
  source: 'Daily Ops board state (board-state.json)',
  tickers,
};

const next = {
  ...mirror,
  generatedAt: nowEasternIso(),
  generator:
    'scripts/regen-house-board.mjs — board section regenerated from the ' +
    'nightly dashboard board-state.json; other sections carried from the ' +
    'TOTALITY unity overhaul 2026-12-08 mirror. Each section carries its ' +
    'own source + as-of and bands STALE past its budget.',
  sections: { ...mirror.sections, board },
  version: mirror.version ?? 1,
};

// ── Wave 2 sections (Proof Wall / Oracle Deck / River / Forge / Collisions)
// Built by ~/workspace/chair/wave2-build/build-wave2-data.mjs from the local
// sources (claim registry, probability ledger, estate records). The builder
// is re-run here when present so the daily carrier stays self-sufficient;
// any failure leaves the previous wave-2 sections carried through untouched.
// PUBLIC-DISCLOSURE FILTER: /command is a public page, so the mirror only
// carries the contest lanes of the Oracle Deck (the life lanes stay on
// TOTALITY LIVE), and river/collision lines matching the sensitive-topic
// denylist are dropped here — never in the private source data.
const WAVE2_DIR = path.join(homedir(), 'workspace/chair/wave2-build');
const WAVE2_BUILDER = path.join(WAVE2_DIR, 'build-wave2-data.mjs');
const WAVE2_DATA = path.join(WAVE2_DIR, 'wave2-data.json');
const SENSITIVE =
  /custod|court|\bTPR\b|\bDSS\b|Ashley|Anastasia|Bentley|Brooklynn|Tara|Swindell|LeBlanc|\bECO\b|\bTDO\b|SNAP|Alignerr|Lionbridge|drug screen|protective order/i;

function wave2Sections() {
  if (existsSync(WAVE2_BUILDER)) {
    try {
      execFileSync(process.execPath, [WAVE2_BUILDER], { stdio: 'pipe', timeout: 120000 });
    } catch (error) {
      console.error(`regen-house-board: wave2 builder failed (${error.message}); falling back to last data file`);
    }
  }
  if (!existsSync(WAVE2_DATA)) return null;
  let data;
  try {
    data = JSON.parse(readFileSync(WAVE2_DATA, 'utf8'));
  } catch {
    return null;
  }
  const w = data?.sections;
  if (!w) return null;
  const out = {};
  const base = (s) =>
    s && typeof s.title === 'string' && typeof s.source === 'string' && typeof s.asOf === 'string';
  if (base(w.proofWall) && Array.isArray(w.proofWall.entries) && w.proofWall.counts) {
    out.proofWall = w.proofWall;
  }
  if (base(w.oracle) && Array.isArray(w.oracle.predictions)) {
    out.oracle = {
      ...w.oracle,
      predictions: w.oracle.predictions.filter((p) => p.lane === 'contest'),
      combined: null,
      fullDeckNote:
        'Contest lanes only on this public page — the full deck, house lanes included, lives on TOTALITY LIVE in the Muse app.',
    };
  }
  if (base(w.river) && Array.isArray(w.river.events)) {
    out.river = { ...w.river, events: w.river.events.filter((e) => !SENSITIVE.test(e.label)).slice(0, 100) };
  }
  if (base(w.forge) && Array.isArray(w.forge.rows)) {
    out.forge = w.forge;
  }
  if (base(w.collisions) && Array.isArray(w.collisions.items)) {
    out.collisions = { ...w.collisions, items: w.collisions.items.filter((c) => !SENSITIVE.test(c.detail)) };
  }
  return Object.keys(out).length ? out : null;
}

const wave2 = wave2Sections();
if (wave2) {
  next.sections = { ...next.sections, ...wave2 };
  next.generator +=
    ' Wave-2 sections regenerated from ~/workspace/chair/wave2-build/wave2-data.json with the public-disclosure filter applied (contest lanes only; sensitive-topic lines dropped).';
}

// ── Wave 3 feeds (aircraft / vessels / hazards) ─────────────────────────
// Server-side mirror of the same public upstreams TOTALITY LIVE reads, so
// /command's map can fall back to a labelled snapshot when a view-time
// fetch is blocked (ADSB.lol sends no CORS header). Public world data
// only — no house content. Failure discipline mirrors the shape-check law:
// a failed layer carries {items: [], error}; a total feeds failure carries
// the previous feeds section through unchanged. Items never invented.
async function fetchJson(url, timeoutMs = 30000) {
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function buildFeeds() {
  const fetchedAt = new Date().toISOString();
  const layers = {};
  try {
    const j = await fetchJson('https://api.adsb.lol/v2/point/37.319/-80.639/250');
    const items = (Array.isArray(j.ac) ? j.ac : [])
      .filter((a) => isFinite(a.lat) && isFinite(a.lon))
      .slice(0, 24)
      .map((a) => ({
        id: a.hex,
        label: (a.r || a.flight || a.hex || '').toString().trim() || a.hex,
        lat: a.lat,
        lon: a.lon,
        value: a.alt_baro != null ? `${a.alt_baro} ft` : 'alt unknown',
        secondary: a.gs != null ? `${Math.round(a.gs)} kt` : '',
        meta: a.t || '',
        timestamp: fetchedAt,
      }));
    layers.aircraft = { source: 'ADSB.lol', fetchedAt, error: null, items };
  } catch (error) {
    layers.aircraft = { source: 'ADSB.lol', fetchedAt, error: error.message, items: [] };
  }
  try {
    const j = await fetchJson('https://meri.digitraffic.fi/api/ais/v1/locations');
    const items = (Array.isArray(j.features) ? j.features : [])
      .filter(
        (f) =>
          Array.isArray(f.geometry?.coordinates) &&
          isFinite(f.geometry.coordinates[0]) &&
          isFinite(f.geometry.coordinates[1]),
      )
      .slice(0, 24)
      .map((f) => ({
        id: String(f.properties?.mmsi ?? f.mmsi ?? ''),
        label: `MMSI ${f.properties?.mmsi ?? f.mmsi ?? 'unknown'}`,
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        value: f.properties?.sog != null ? `${f.properties.sog} kt` : 'sog unknown',
        secondary: f.properties?.cog != null ? `${Math.round(f.properties.cog)}° heading` : '',
        meta: 'Finland/Baltic AIS',
        timestamp: f.properties?.timestampExternal
          ? new Date(f.properties.timestampExternal).toISOString()
          : fetchedAt,
      }));
    layers.vessels = { source: 'Digitraffic AIS', fetchedAt, error: null, items };
  } catch (error) {
    layers.vessels = { source: 'Digitraffic AIS', fetchedAt, error: error.message, items: [] };
  }
  try {
    const j = await fetchJson('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50');
    const items = (Array.isArray(j.events) ? j.events : [])
      .map((e) => {
        const g = [...(e.geometry || [])]
          .filter((p) => p.type === 'Point' && Array.isArray(p.coordinates))
          .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
        if (!g) return null;
        return {
          id: e.id,
          label: e.title,
          lat: g.coordinates[1],
          lon: g.coordinates[0],
          value: e.categories?.[0]?.title || 'Event',
          secondary:
            g.magnitudeValue != null ? `${g.magnitudeValue} ${g.magnitudeUnit || ''}`.trim() : '',
          meta: '',
          timestamp: g.date || fetchedAt,
        };
      })
      .filter(Boolean)
      .slice(0, 12);
    layers.hazards = { source: 'NASA EONET', fetchedAt, error: null, items };
  } catch (error) {
    layers.hazards = { source: 'NASA EONET', fetchedAt, error: error.message, items: [] };
  }
  return {
    title: 'Live feeds — map layers',
    source: 'ADSB.lol · Digitraffic AIS · NASA EONET (public world data)',
    asOf: fetchedAt,
    staleAfterHours: 26,
    layers,
  };
}

try {
  const feeds = await buildFeeds();
  next.sections = { ...next.sections, feeds };
  next.generator +=
    ' Wave-3 feeds section fetched server-side at regen time from ADSB.lol, Digitraffic AIS and NASA EONET.';
} catch (error) {
  console.error(
    `regen-house-board: feeds build failed (${error.message}); carrying previous feeds section through`,
  );
}

// Shape check: every field public/command.html consumes must be present.
const S = next.sections;
const need = (cond, what) => {
  if (!cond) fail(`shape check failed: missing ${what}`);
};
need(typeof next.generatedAt === 'string', 'generatedAt');
need(typeof next.generator === 'string', 'generator');
for (const name of ['board', 'contests', 'devices', 'estate', 'news', 'quantumAlert']) {
  need(S[name], `sections.${name}`);
  need(typeof S[name].asOf === 'string', `sections.${name}.asOf`);
  need(typeof S[name].source === 'string', `sections.${name}.source`);
}
need(
  S.board.tickers.every((t) => t.key && t.value != null && t.note != null),
  'board.tickers[{key,value,note}]',
);
need(Array.isArray(S.contests.lanes) && typeof S.contests.combined === 'string', 'contests.lanes/combined');
need(Array.isArray(S.estate.rows), 'estate.rows');
need(Array.isArray(S.devices.rows), 'devices.rows');
need(Array.isArray(S.news.items) && typeof S.news.awaiting === 'string', 'news.items/awaiting');
need(
  typeof S.quantumAlert.headline === 'string' &&
    typeof S.quantumAlert.grade === 'string' &&
    typeof S.quantumAlert.bottomLine === 'string',
  'quantumAlert.headline/grade/bottomLine',
);
// Wave-2 sections are optional in the mirror, but when present they must be whole.
for (const name of ['proofWall', 'oracle', 'river', 'forge', 'collisions']) {
  if (!S[name]) continue;
  need(typeof S[name].asOf === 'string', `sections.${name}.asOf`);
  need(typeof S[name].source === 'string', `sections.${name}.source`);
}
if (S.proofWall) {
  need(Array.isArray(S.proofWall.entries) && S.proofWall.counts?.total != null, 'proofWall.entries/counts');
}
if (S.oracle) need(Array.isArray(S.oracle.predictions), 'oracle.predictions');
if (S.river) need(Array.isArray(S.river.events), 'river.events');
if (S.forge) need(Array.isArray(S.forge.rows), 'forge.rows');
if (S.collisions) need(Array.isArray(S.collisions.items), 'collisions.items');
// Wave-3 feeds: optional, but when present every layer command.html consumes
// must be whole — {source, fetchedAt, error, items[{id,label,lat,lon}]}.
if (S.feeds) {
  need(typeof S.feeds.asOf === 'string' && typeof S.feeds.source === 'string', 'feeds.asOf/source');
  for (const layer of ['aircraft', 'vessels', 'hazards']) {
    const L = S.feeds.layers?.[layer];
    need(L && typeof L.source === 'string' && Array.isArray(L.items), `feeds.layers.${layer}`);
    need(
      L.items.every(
        (i) => i.id != null && typeof i.label === 'string' && isFinite(i.lat) && isFinite(i.lon),
      ),
      `feeds.layers.${layer}.items[{id,label,lat,lon}]`,
    );
  }
}

writeFileSync(MIRROR_PATH, JSON.stringify(next));
console.log(
  `regen-house-board: wrote ${MIRROR_PATH} — board as of ${board.asOf}, ` +
    `${tickers.length} tickers (${orderedKeys.join(', ')}), generatedAt ${next.generatedAt}`,
);
