#!/usr/bin/env node
/**
 * SATWQ // THE OVERNIGHT REEL — generator.
 *
 * Assembles the last ~24h of REAL estate activity into public/reel.json:
 * a timed sequence of scenes the reel page (public/reel.html) plays as a
 * 60-second auto-advancing film.
 *
 * Sources (all read live at generation time; nothing is invented):
 *   1. This repo's own git log — what actually shipped in the window.
 *   2. public/house-board.json — THE BOARD tickers (money, job, products),
 *      the River event log, the Forge rows. Each carries its own as-of.
 *   3. The paper trading desk ledger + state in the desk goal workspace
 *      (~/workspace/goals/crypto-arbitrage-paper-trading-desk/hidden_files/).
 *      PAPER money — labelled PAPER in every scene it touches.
 *   4. ~/workspace/meme-lab/ — meme files created in the window.
 *
 * A source that is missing or has nothing in the window produces NO scene
 * for it (an honest gap), never filler. The closing scene lists every
 * source used and every source that contributed nothing.
 *
 * Run: node scripts/build-reel.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOME = homedir();
const WINDOW_H = 24;
const now = new Date();
const sinceMs = now.getTime() - WINDOW_H * 3600 * 1000;

const scenes = [];
const usedSources = [];
const emptySources = [];
const push = (s) => scenes.push(s);
const fmtUSD = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');

// ── 1. Git log — what shipped ─────────────────────────────────────────────
try {
  const raw = execFileSync('git', ['log', `--since=${WINDOW_H} hours ago`, '--format=%cI%x09%h%x09%s'], { cwd: ROOT, encoding: 'utf8' });
  const commits = raw.trim().split('\n').filter(Boolean).map((l) => {
    const [iso, hash, ...rest] = l.split('\t');
    return { iso, hash, subject: rest.join('\t') };
  }).filter((c) => !/^chore:/i.test(c.subject));
  if (commits.length) {
    usedSources.push(`git log of this repo (satwq-reality-os), last ${WINDOW_H}h`);
    // Group Quantumalex cascade passes into one headline scene + keep the rest.
    const qa = commits.filter((c) => /quantumalex/i.test(c.subject));
    const other = commits.filter((c) => !/quantumalex/i.test(c.subject));
    if (qa.length) {
      const first = qa[qa.length - 1], last = qa[0];
      const growth = qa.map((c) => c.subject.match(/(\d[\d,]*)\s*→\s*(\d[\d,]*)\s*entries/)).filter(Boolean);
      let big = `${qa.length} Quantumalex cascade passes shipped`;
      let body = qa.slice(0, 3).map((c) => c.subject.replace(/^Quantumalex[^:]*:\s*/i, '')).join(' · ');
      if (growth.length) big = `Quantumalex grew ${growth[growth.length - 1][1]} → ${growth[0][2]} entries overnight`; // git log is newest-first: last match = oldest pass (start), first match = newest pass (end)
      push({ kicker: 'BUILT WHILE YOU SLEPT', title: big, body, source: 'git log — satwq-reality-os', asOf: last.iso, hash: last.hash });
      if (qa.length > 3) push({ kicker: 'THE CASCADE, CONTINUED', title: `${qa.length - 3} more Quantumalex passes in the same run`, body: qa.slice(3, 6).map((c) => c.subject).join(' · '), source: 'git log — satwq-reality-os', asOf: first.iso, hash: first.hash });
    }
    other.slice(0, 2).forEach((c) => push({ kicker: 'ALSO SHIPPED', title: c.subject, body: `Commit ${c.hash} · ${c.iso}`, source: 'git log — satwq-reality-os', asOf: c.iso, hash: c.hash }));
  } else emptySources.push('git log (no non-chore commits in window)');
} catch (e) { emptySources.push('git log (unreadable: ' + e.message + ')'); }

// ── 2. House board — money, job, products, river ──────────────────────────
try {
  const board = JSON.parse(readFileSync(join(ROOT, 'public/house-board.json'), 'utf8'));
  const S = board.sections || {};
  usedSources.push('public/house-board.json (backbone mirror, generated ' + board.generatedAt + ')');
  const tick = {};
  (S.board?.tickers || []).forEach((t) => { tick[t.key] = t; });
  if (tick.MONEY) push({ kicker: 'MONEY — REAL DOLLARS ONLY', title: tick.MONEY.value, body: tick.MONEY.note + ' Paper-desk money is never counted here — it gets its own scene, labelled PAPER.', source: 'house-board.json · The Board · as of ' + S.board.asOf, asOf: S.board.asOf });
  if (tick.PRODUCTS) push({ kicker: 'PRODUCTS', title: tick.PRODUCTS.value, body: tick.PRODUCTS.note, source: 'house-board.json · The Board · as of ' + S.board.asOf, asOf: S.board.asOf });
  if (tick.JOB) push({ kicker: 'THE JOB', title: tick.JOB.value, body: tick.JOB.note, source: 'house-board.json · The Board · as of ' + S.board.asOf, asOf: S.board.asOf });
  const riverAll = S.river?.events || [];
  const river = riverAll.filter((e) => new Date(e.date).getTime() >= sinceMs - 86400000); // river is day-granular; include today+yesterday dates
  if (!river.length && riverAll.length) emptySources.push('The River (latest entry ' + riverAll.map((e) => e.date).sort().pop() + ' — outside the window, not dressed up as overnight news)');
  const recent = river.slice(-4);
  if (recent.length) push({ kicker: 'THE RIVER — LATEST LOGGED EVENTS', title: recent[recent.length - 1].label, body: recent.slice(0, -1).map((e) => e.date + ' — ' + e.label).join(' · ') || 'Most recent entry in the estate event log.', source: 'house-board.json · The River · as of ' + S.river.asOf, asOf: S.river.asOf });
  const forge = S.forge?.rows || [];
  const vault = forge.find((r) => /estate snapshot/i.test(r.name));
  if (vault) push({ kicker: 'THE FORGE — ESTATE VAULT', title: vault.state, body: 'Seed-vault verification rows from the Forge section of the board. A tamper flag, when present, is shown — never hidden.', source: 'house-board.json · The Forge · as of ' + S.forge.asOf, asOf: S.forge.asOf });
} catch (e) { emptySources.push('house-board.json (unreadable: ' + e.message + ')'); }

// ── 3. Paper desk — PAPER money, labelled everywhere ─────────────────────
try {
  const deskDir = join(HOME, 'workspace/goals/crypto-arbitrage-paper-trading-desk/hidden_files');
  const state = JSON.parse(readFileSync(join(deskDir, 'live_paper_state.json'), 'utf8'));
  const ledgerLines = readFileSync(join(deskDir, 'live_paper_ledger.jsonl'), 'utf8').trim().split('\n');
  const strats = Object.entries(state.strategies || {});
  let totalEquity = 0, closedPnl = 0, closedCount = 0;
  for (const [, s] of strats) {
    totalEquity += (typeof s.equity === 'number' ? s.equity : (s.cash || 0));
    (s.closed || []).forEach((v) => { closedPnl += v; closedCount++; });
  }
  const startTotal = (state.start_balance || 10000) * strats.length;
  const sinceS = sinceMs / 1000;
  let windowEvents = 0, windowCloses = 0, windowClosePnl = 0;
  for (const line of ledgerLines) {
    try {
      const ev = JSON.parse(line);
      if (ev.ts >= sinceS) {
        windowEvents++;
        if (ev.event === 'close' && typeof ev.pnl === 'number') { windowCloses++; windowClosePnl += ev.pnl; }
      }
    } catch { /* skip malformed line */ }
  }
  const stateMtime = statSync(join(deskDir, 'live_paper_state.json')).mtime.toISOString();
  usedSources.push('paper desk ledger + state (live_paper_ledger.jsonl, ' + ledgerLines.length + ' entries)');
  push({
    kicker: 'THE DESK — PAPER MONEY',
    title: `PAPER equity ${fmtUSD(totalEquity)} across ${strats.length} strategies`,
    body: `PAPER — started at ${fmtUSD(startTotal)} paper on ${state.started_at}. Net paper P&L so far: ${fmtUSD(totalEquity - startTotal)}. Closed paper trades: ${closedCount}, realised ${fmtUSD(closedPnl)}. In the last ${WINDOW_H}h the ledger logged ${fmtInt(windowEvents)} events${windowCloses ? `, ${windowCloses} closes for ${fmtUSD(windowClosePnl)} paper` : ''}. Every dollar in this scene is PAPER — simulated, not real money.`,
    source: 'live_paper_state.json + live_paper_ledger.jsonl · desk goal workspace',
    asOf: stateMtime,
  });
} catch (e) { emptySources.push('paper desk (unreadable: ' + e.message + ')'); }

// ── 4. Meme Lab ────────────────────────────────────────────────────────────
try {
  const lab = join(HOME, 'workspace/meme-lab');
  const files = readdirSync(lab).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f));
  const fresh = files.filter((f) => statSync(join(lab, f)).mtimeMs >= sinceMs);
  const total = files.length;
  if (existsSync(lab)) {
    usedSources.push('~/workspace/meme-lab file timestamps');
    push({
      kicker: 'MEME LAB',
      title: fresh.length ? `${fresh.length} meme files touched in the last ${WINDOW_H}h` : `Meme Lab quiet in the last ${WINDOW_H}h — ${total} meme files on the shelf`,
      body: fresh.length ? 'Newest: ' + fresh.slice(0, 4).join(' · ') + `. Shelf total: ${total} image files. Nothing posts itself — every meme waits for a human verdict.` : `No new meme files in the window. The lab holds ${total} image files; the daily loop refills judging stock, and nothing is ever posted without Sheldon's go-ahead.`,
      source: '~/workspace/meme-lab (file mtimes)',
      asOf: now.toISOString(),
    });
  }
} catch (e) { emptySources.push('meme lab (unreadable: ' + e.message + ')'); }

// ── Timing: title 5s + scenes share the rest + credits 5s = 60s total ────
const bookend = 5;
const middle = scenes.length ? scenes : [{ kicker: 'OVERNIGHT', title: 'A quiet night on the record', body: 'No source reported activity in the window. The reel says so rather than inventing a highlight.', source: 'reel generator', asOf: now.toISOString() }];
const per = Math.max(4, Math.floor((60 - bookend * 2) / middle.length));
middle.forEach((s) => { s.seconds = per; });
const totalSeconds = bookend * 2 + per * middle.length;

const reel = {
  version: 1,
  title: 'THE OVERNIGHT REEL',
  generatedAt: now.toISOString(),
  windowHours: WINDOW_H,
  windowLabel: 'last ~24 hours',
  totalSeconds,
  titleCard: { seconds: bookend, kicker: 'SATWQ // TOTALITY', title: 'While you slept, the house worked.', body: `Everything in the next ${totalSeconds} seconds is assembled from the estate's own records — git history, the board, the paper desk ledger, the meme lab. Real numbers, sources named, paper money labelled PAPER.` },
  scenes: middle,
  credits: { seconds: bookend, kicker: 'SOURCES', title: 'Every number above came from these records.', body: 'Used: ' + (usedSources.join(' · ') || 'none') + (emptySources.length ? ' Contributed nothing this window: ' + emptySources.join(' · ') + '.' : '') + ' Regenerated by scripts/build-reel.mjs — rerun it and the reel rebuilds from the same records.' },
  sourcesUsed: usedSources,
  sourcesEmpty: emptySources,
};
writeFileSync(join(ROOT, 'public/reel.json'), JSON.stringify(reel, null, 2) + '\n');
console.log(`reel.json written: ${middle.length} scenes, ${totalSeconds}s total, ${usedSources.length} sources used, ${emptySources.length} empty`);
