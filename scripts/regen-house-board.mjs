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
import { readFileSync, writeFileSync } from 'node:fs';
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

writeFileSync(MIRROR_PATH, JSON.stringify(next));
console.log(
  `regen-house-board: wrote ${MIRROR_PATH} — board as of ${board.asOf}, ` +
    `${tickers.length} tickers (${orderedKeys.join(', ')}), generatedAt ${next.generatedAt}`,
);
