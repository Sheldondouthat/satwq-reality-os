/*
 * SATWQ // TICKER WALL — shared component for every Reality OS page.
 *
 * Phase 3 (2026-12-15): one wall, every page (/command, /bridge, /circle,
 * /floor, /helm, /river, and the God's Eye app root). Bigger type for TV
 * distance, many lanes, every item a link, every lane stamped with its
 * source + as-of time (America/New_York) and an honest STALE band when a
 * lane outlives its budget. Lanes show/hide individually; the choice is
 * saved on this device (localStorage). Data comes only from real, free,
 * keyless sources — the site's own /api/* stack, same-origin house
 * snapshots, and CORS-open public feeds. A lane that cannot load says so
 * in plain words; no number is ever invented.
 *
 * Phase 3.1 (2026-12-15): items bold + larger with an at-rest gold
 * underline (no hover on a TV), lane meta and item times raised to
 * distance-legible size/weight/contrast, the wall bounded to a share of
 * the viewport with its own internal scroll so host-page content stays
 * reachable, unplayed sports fixtures show the bare matchup + start
 * time instead of a placeholder 0 @ 0, and item time stamps dedupe
 * against times already stated in the item text.
 *
 * Phase 3.2 (2026-12-15): lane rows are a fixed, pinned-line-height
 * height and the wall's max-height is an exact multiple of it, so the
 * resting view always shows whole lanes — never a half-cut row — and
 * the pinned footprint shrinks (tighter bar, 6 whole lanes). Every
 * fetch carries an 8s timeout so a slow source lands in its honest
 * unavailable state instead of hanging a lane on "loading…". New SKY
 * lane: Pembroke sunrise/sunset + day length from Open-Meteo and a
 * computed moon phase (labelled computed, never observed). Keyboard
 * focus outlines on items and bar buttons.
 *
 * Phase 3.3 (2026-12-15): the bar carries the same room menu on every
 * page (Home / Command / Circle / Bridge / Helm / River / Floor), so
 * the top menu is reachable from anywhere. The marquee's second
 * (duplicate) item set is classed .tw-dup so the Circle's ambient
 * stacked layout can lay out one copy of each lane in full.
 *
 * Phase 3.3c (2026-12-15): the bar gains a labeled "Ambient" button on
 * any page that provides an ambient overlay (an element with
 * id="ambient" — today only the Circle). Phase 3.3 shipped the
 * overlay but its only entry button lived in a QR card at the bottom
 * of the Circle's gate-locked page body, so no ambient control was
 * visible where anyone looks for it; the button now sits in the
 * always-visible bar and fires the page's own open handler (the
 * Circle's delegated click listener accepts id="tw-ambient-btn").
 */
(function () {
  'use strict';

  var ET_ZONE = 'America/New_York';
  var PREF_KEY = 'satwq.tw.prefs.v1';
  var PEMBROKE = { lat: 37.3031, lon: -80.6015 };

  // ---------------------------------------------------------------- utils
  function $(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function fmtET(iso, withDate) {
    if (!iso) return '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso + ' (date only)';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var opts = {
      timeZone: ET_ZONE,
      hour: 'numeric',
      minute: '2-digit',
      second: undefined,
      hour12: true,
    };
    if (withDate) {
      opts.month = 'short';
      opts.day = 'numeric';
    }
    try {
      return d.toLocaleString('en-US', opts) + ' ET';
    } catch (e) {
      return d.toISOString();
    }
  }
  function fmtClock(d, zone) {
    try {
      return d.toLocaleTimeString('en-US', {
        timeZone: zone,
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch (e) {
      return '';
    }
  }
  function fmtDateET(d) {
    try {
      return d.toLocaleDateString('en-US', {
        timeZone: ET_ZONE,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch (e) {
      return '';
    }
  }
  function ageText(iso) {
    if (!iso) return '';
    var ms = Date.now() - new Date(iso).getTime();
    if (isNaN(ms)) return '';
    var min = Math.floor(ms / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return min + 'm old';
    var h = Math.floor(min / 60);
    if (h < 48) return h + 'h ' + (min % 60) + 'm old';
    return Math.floor(h / 24) + 'd old';
  }
  // Every fetch is capped: a slow source resolves to the lane's honest
  // unavailable state within FETCH_TIMEOUT_MS instead of hanging the
  // lane on "loading…" (Phase 3.2 — Giles County took ~20s at first
  // paint before this cap existed).
  var FETCH_TIMEOUT_MS = 8000;
  function getJSON(url) {
    var opts = { cache: 'no-store' };
    var timer = null;
    if (typeof AbortController !== 'undefined') {
      var ctl = new AbortController();
      opts.signal = ctl.signal;
      timer = setTimeout(function () {
        ctl.abort();
      }, FETCH_TIMEOUT_MS);
    }
    return fetch(url, opts)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(
        function (d) {
          if (timer) clearTimeout(timer);
          return d;
        },
        function (err) {
          if (timer) clearTimeout(timer);
          if (err && err.name === 'AbortError') {
            throw new Error(
              'no answer within ' + FETCH_TIMEOUT_MS / 1000 + 's',
            );
          }
          throw err;
        },
      );
  }
  function arrow(pct) {
    if (pct == null || isNaN(pct)) return '';
    if (pct > 0) return ' ▲' + Math.abs(pct).toFixed(2) + '%';
    if (pct < 0) return ' ▼' + Math.abs(pct).toFixed(2) + '%';
    return ' ■0.00%';
  }
  function money(n, dec) {
    if (n == null || isNaN(n)) return '—';
    return (
      '$' +
      Number(n).toLocaleString('en-US', {
        minimumFractionDigits: dec == null ? 0 : dec,
        maximumFractionDigits: dec == null ? 0 : dec,
      })
    );
  }

  // ---------------------------------------------------------------- prefs
  var prefs = { hidden: [], collapsed: false };
  try {
    var raw = window.localStorage.getItem(PREF_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.hidden)) prefs.hidden = parsed.hidden;
      if (parsed && parsed.collapsed) prefs.collapsed = true;
    }
  } catch (e) {
    /* private mode — prefs simply do not persist */
  }
  var scriptEl = document.currentScript;
  if (scriptEl && scriptEl.getAttribute('data-start') === 'slim') {
    if (!raw) prefs.collapsed = true;
  }
  function savePrefs() {
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch (e) {
      /* ignore */
    }
  }

  // ---------------------------------------------------------------- lanes
  // Each loader returns { items: [{t, href, ext}], asOf: ISO string }.
  // budgetMin: past this age the lane bands STALE with its age.
  var LANES = [
    {
      key: 'board',
      name: 'THE BOARD',
      source: 'Daily Ops board state · house-board.json',
      budgetMin: 48 * 60,
      refreshMs: 10 * 60 * 1000,
      load: function () {
        return getJSON('/house-board.json').then(function (d) {
          var b = d.sections.board;
          return {
            asOf: d.generatedAt || b.asOf,
            items: b.tickers.map(function (t) {
              return {
                t: t.key + ' — ' + t.value,
                href: '/command',
                title: t.note || '',
              };
            }),
          };
        });
      },
    },
    {
      key: 'volvo',
      name: 'VOLVO GATE',
      source: 'Daily Ops board state · JOB ticker',
      budgetMin: 48 * 60,
      refreshMs: 10 * 60 * 1000,
      load: function () {
        return getJSON('/house-board.json').then(function (d) {
          var job = null;
          d.sections.board.tickers.forEach(function (t) {
            if (t.key === 'JOB') job = t;
          });
          var items = [];
          if (job) {
            items.push({
              t: 'VOLVO — ' + job.value,
              href: '/command',
              title: job.note || '',
            });
            if (job.note) items.push({ t: job.note, href: '/command' });
          }
          return { asOf: d.generatedAt || d.sections.board.asOf, items: items };
        });
      },
    },
    {
      key: 'pool',
      name: 'THE POOL · CONTESTS',
      source: 'Daily Ops board state · contests section',
      budgetMin: 8 * 24 * 60,
      refreshMs: 10 * 60 * 1000,
      load: function () {
        return getJSON('/house-board.json').then(function (d) {
          var c = d.sections.contests;
          var items = (c.lanes || []).map(function (l) {
            return {
              t:
                l.name +
                ' — ' +
                l.state +
                (l.deadline ? ' · deadline ' + l.deadline : '') +
                (l.odds ? ' · odds ' + l.odds : ''),
              href: '/command',
            };
          });
          if (c.combined) {
            items.unshift({ t: c.combined, href: '/command' });
          }
          return { asOf: c.asOf, items: items };
        });
      },
    },
    {
      key: 'sports',
      name: 'SPORTS',
      source: 'ESPN public scoreboards',
      budgetMin: 20,
      refreshMs: 60 * 1000,
      load: function () {
        var leagues = [
          { path: 'football/nfl', tag: 'NFL', web: 'nfl' },
          { path: 'basketball/nba', tag: 'NBA', web: 'nba' },
          { path: 'hockey/nhl', tag: 'NHL', web: 'nhl' },
          {
            path: 'football/college-football',
            tag: 'NCAAF',
            web: 'college-football',
          },
        ];
        return Promise.all(
          leagues.map(function (lg) {
            return getJSON(
              'https://site.api.espn.com/apis/site/v2/sports/' +
                lg.path +
                '/scoreboard',
            )
              .then(function (d) {
                return (d.events || []).slice(0, 8).map(function (ev) {
                  var comp = (ev.competitions || [])[0] || {};
                  var cs = comp.competitors || [];
                  var type = (ev.status && ev.status.type) || {};
                  // Unplayed games carry a placeholder 0 score in the feed;
                  // show the bare matchup and let the item's own start-time
                  // stamp speak (ESPN's detail would just repeat it).
                  var isPre = type.state === 'pre';
                  var parts = cs.map(function (c) {
                    var ab =
                      (c.team && (c.team.abbreviation || c.team.displayName)) ||
                      '?';
                    return isPre || c.score == null ? ab : ab + ' ' + c.score;
                  });
                  var state = isPre ? '' : type.detail || '';
                  return {
                    t:
                      lg.tag +
                      ' · ' +
                      parts.join(' @ ') +
                      (state ? ' · ' + state : ''),
                    href:
                      'https://www.espn.com/' +
                      lg.web +
                      '/game/_/gameId/' +
                      ev.id,
                    ext: true,
                    time: ev.date,
                  };
                });
              })
              .catch(function () {
                return [];
              });
          }),
        ).then(function (per) {
          var items = [];
          per.forEach(function (arr) {
            items = items.concat(arr);
          });
          if (!items.length) throw new Error('no events');
          return { asOf: new Date().toISOString(), items: items };
        });
      },
    },
    {
      key: 'markets',
      name: 'MARKETS · FX + BTC',
      source: 'Reality OS /api/markets (Frankfurter ECB · Coinbase · Binance US)',
      budgetMin: 30,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON('/api/markets').then(function (d) {
          var items = [];
          if (d.crypto && d.crypto.btc && d.crypto.btc.medianUsd) {
            items.push({
              t: 'BTC ' + money(d.crypto.btc.medianUsd) + ' (median spot)',
              href: 'https://www.coingecko.com/en/coins/bitcoin',
              ext: true,
            });
          }
          if (d.fx && d.fx.rates) {
            items.push({
              t: 'EUR/USD ref ' + d.fx.rates.EUR + ' per $1 · ECB daily ref ' + (d.fx.date || ''),
              href: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
              ext: true,
            });
            items.push({
              t: 'GBP/USD ref ' + d.fx.rates.GBP + ' per $1',
              href: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
              ext: true,
            });
            items.push({
              t: 'USD/JPY ref ' + d.fx.rates.JPY,
              href: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
              ext: true,
            });
          }
          if (!items.length) throw new Error('empty markets payload');
          return { asOf: d.generatedAt, items: items };
        });
      },
    },
    {
      key: 'crypto',
      name: 'CRYPTO MAJORS',
      source: 'CoinGecko free tier',
      budgetMin: 15,
      refreshMs: 60 * 1000,
      load: function () {
        var coins = [
          ['bitcoin', 'BTC'],
          ['ethereum', 'ETH'],
          ['solana', 'SOL'],
          ['ripple', 'XRP'],
          ['dogecoin', 'DOGE'],
          ['cardano', 'ADA'],
          ['chainlink', 'LINK'],
        ];
        var ids = coins
          .map(function (c) {
            return c[0];
          })
          .join(',');
        return getJSON(
          'https://api.coingecko.com/api/v3/simple/price?ids=' +
            ids +
            '&vs_currencies=usd&include_24hr_change=true',
        ).then(function (d) {
          var items = coins
            .filter(function (c) {
              return d[c[0]] && d[c[0]].usd;
            })
            .map(function (c) {
              var q = d[c[0]];
              return {
                t:
                  c[1] +
                  ' ' +
                  money(q.usd, q.usd < 10 ? 3 : 0) +
                  arrow(q.usd_24h_change) +
                  ' 24h',
                href: 'https://www.coingecko.com/en/coins/' + c[0],
                ext: true,
              };
            });
          if (!items.length) throw new Error('empty crypto payload');
          return { asOf: new Date().toISOString(), items: items };
        });
      },
    },
    {
      key: 'weather',
      name: 'PEMBROKE WEATHER',
      source: 'Open-Meteo · Pembroke, VA',
      budgetMin: 60,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON(
          'https://api.open-meteo.com/v1/forecast?latitude=' +
            PEMBROKE.lat +
            '&longitude=' +
            PEMBROKE.lon +
            '&current=temperature_2m,apparent_temperature,precipitation,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&timezone=America%2FNew_York',
        ).then(function (d) {
          var c = d.current || {};
          var dy = d.daily || {};
          // Open-Meteo returns local wall time without an offset; rebuild an
          // offset-carrying ISO from utc_offset_seconds so ages band right
          // in any viewer timezone.
          var cIso = c.time || null;
          if (cIso && d.utc_offset_seconds != null) {
            var off = d.utc_offset_seconds;
            var sign = off < 0 ? '-' : '+';
            var ao = Math.abs(off);
            var oh = String(Math.floor(ao / 3600)).padStart(2, '0');
            var om = String(Math.floor((ao % 3600) / 60)).padStart(2, '0');
            cIso = cIso + sign + oh + ':' + om;
          }
          var items = [
            {
              t:
                'Pembroke now ' +
                Math.round(c.temperature_2m) +
                '°F · feels ' +
                Math.round(c.apparent_temperature) +
                '°F · wind ' +
                Math.round(c.wind_speed_10m) +
                ' mph',
              href: 'https://forecast.weather.gov/MapClick.php?lat=37.3031&lon=-80.6015',
              ext: true,
              time: cIso,
            },
            {
              t:
                'Today high ' +
                Math.round((dy.temperature_2m_max || [0])[0]) +
                '°F · low ' +
                Math.round((dy.temperature_2m_min || [0])[0]) +
                '°F · rain chance ' +
                ((dy.precipitation_probability_max || [0])[0] || 0) +
                '%',
              href: 'https://forecast.weather.gov/MapClick.php?lat=37.3031&lon=-80.6015',
              ext: true,
            },
          ];
          return { asOf: cIso || new Date().toISOString(), items: items };
        });
      },
    },
    {
      key: 'sky',
      name: 'SKY · PEMBROKE',
      source: 'Open-Meteo sun times · moon phase computed',
      budgetMin: 12 * 60,
      refreshMs: 30 * 60 * 1000,
      load: function () {
        return getJSON(
          'https://api.open-meteo.com/v1/forecast?latitude=' +
            PEMBROKE.lat +
            '&longitude=' +
            PEMBROKE.lon +
            '&daily=sunrise,sunset&timezone=America%2FNew_York&forecast_days=2',
        ).then(function (d) {
          var dy = d.daily || {};
          var rises = dy.sunrise || [];
          var sets = dy.sunset || [];
          if (!rises.length || !sets.length) {
            throw new Error('no sun times in payload');
          }
          // Open-Meteo daily sun times are ET wall-clock strings
          // ("2026-12-15T07:24") because the request pins the timezone;
          // format the clock part directly instead of Date-parsing it
          // in the viewer's own timezone.
          function sunClock(iso) {
            var m = /T(\d{2}):(\d{2})/.exec(iso || '');
            if (!m) return String(iso);
            var h = Number(m[1]);
            var ap = h >= 12 ? 'PM' : 'AM';
            h = h % 12 || 12;
            return h + ':' + m[2] + ' ' + ap + ' ET';
          }
          function dayLen(riseIso, setIso) {
            var rm = /T(\d{2}):(\d{2})/.exec(riseIso || '');
            var sm = /T(\d{2}):(\d{2})/.exec(setIso || '');
            if (!rm || !sm) return '';
            var mins =
              Number(sm[1]) * 60 +
              Number(sm[2]) -
              (Number(rm[1]) * 60 + Number(rm[2]));
            if (mins <= 0) return '';
            return (
              ' · day length ' +
              Math.floor(mins / 60) +
              'h ' +
              (mins % 60) +
              'm'
            );
          }
          // Moon phase is computed from the date (mean synodic month,
          // anchored on the 2000-01-06 new moon) — labelled computed in
          // the lane source line; it is an approximation, not an
          // observation.
          var synodic = 29.530588853;
          var ageDays =
            ((Date.now() / 86400000 - 10957.5) % synodic + synodic) %
            synodic;
          var illum = Math.round((1 - Math.cos((2 * Math.PI * ageDays) / synodic)) * 50);
          var names = [
            'New Moon',
            'Waxing Crescent',
            'First Quarter',
            'Waxing Gibbous',
            'Full Moon',
            'Waning Gibbous',
            'Last Quarter',
            'Waning Crescent',
          ];
          var phaseName =
            names[Math.floor(((ageDays / synodic) * 8 + 0.5)) % 8];
          var items = [
            {
              t:
                'Sunrise ' +
                sunClock(rises[0]) +
                ' · sunset ' +
                sunClock(sets[0]) +
                dayLen(rises[0], sets[0]),
              href: 'https://open-meteo.com/',
              ext: true,
            },
            {
              t:
                'Moon: ' +
                phaseName +
                ' · ' +
                illum +
                '% lit · day ' +
                ageDays.toFixed(1) +
                ' of the cycle (computed)',
              href: 'https://www.timeanddate.com/moon/phases/',
              ext: true,
            },
          ];
          if (rises[1] && sets[1]) {
            items.push({
              t:
                'Tomorrow — sunrise ' +
                sunClock(rises[1]) +
                ' · sunset ' +
                sunClock(sets[1]),
              href: 'https://open-meteo.com/',
              ext: true,
            });
          }
          return { asOf: new Date().toISOString(), items: items };
        });
      },
    },
    {
      key: 'alerts',
      name: 'VA WEATHER ALERTS',
      source: 'National Weather Service via /api/nws-alerts-va',
      budgetMin: 30,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON('/api/nws-alerts-va').then(function (d) {
          var items = (d.items || []).slice(0, 10).map(function (it) {
            var ev = it.event || it.headline || 'Weather alert';
            var area = (it.area || '')
              .split(';')
              .map(function (s) {
                return s.trim();
              })
              .filter(Boolean)
              .slice(0, 3)
              .join(', ');
            return {
              t: ev + (area ? ' — ' + area : ''),
              href: 'https://alerts.weather.gov/search?area=VA',
              ext: true,
              time: it.sent || it.effective || null,
            };
          });
          if (!items.length) {
            items = [
              {
                t: 'No active NWS alerts for Virginia right now',
                href: 'https://alerts.weather.gov/search?area=VA',
                ext: true,
              },
            ];
          }
          return { asOf: d.generatedAt, items: items };
        });
      },
    },
    {
      key: 'river',
      name: 'NEW RIVER · GLEN LYN',
      source: 'USGS NWIS via /api/usgs-water-glen-lyn + S6 fusion',
      budgetMin: 90,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return Promise.all([
          getJSON('/api/usgs-water-glen-lyn'),
          getJSON('/api/fusion-river').catch(function () {
            return null;
          }),
        ]).then(function (res) {
          var d = res[0];
          var items = [
            {
              t:
                'New River at Glen Lyn — gage ' +
                d.gageHeightFt +
                ' ft · flow ' +
                Number(d.dischargeCfs).toLocaleString('en-US') +
                ' cfs' +
                (d.approvalStatus ? ' · ' + d.approvalStatus : ''),
              href: 'https://waterdata.usgs.gov/monitoring-location/03176500/',
              ext: true,
              time: d.dataTime,
            },
          ];
          var f = res[1];
          if (f && f.verdict && f.verdict.condition) {
            var v = f.verdict;
            var vt = 'S6 fusion verdict: ' + v.condition;
            if (v.trend && v.trend.direction) {
              vt +=
                ' · ' +
                v.trend.direction +
                ' ' +
                (v.trend.deltaFt >= 0 ? '+' : '') +
                v.trend.deltaFt +
                ' ft over ' +
                v.trend.overHours +
                'h';
            }
            items.push({ t: vt, href: '/river', time: f.generatedAt });
          }
          return { asOf: d.dataTime || d.generatedAt, items: items };
        });
      },
    },
    {
      key: 'quakes',
      name: 'EARTHQUAKES',
      source: 'USGS · JMA · BMKG via /api/quakes',
      budgetMin: 30,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON('/api/quakes').then(function (d) {
          var qs = (d.quakes || [])
            .filter(function (q) {
              return q.mag != null && q.mag >= 2.5;
            })
            .sort(function (a, b) {
              return b.mag - a.mag;
            })
            .slice(0, 12);
          var items = qs.map(function (q) {
            var isUsgs = (q.sources || []).indexOf('usgs') >= 0;
            var evId = String(q.id || '').split(':')[1];
            return {
              t: 'M' + Number(q.mag).toFixed(1) + ' · ' + q.place,
              href:
                isUsgs && evId
                  ? 'https://earthquake.usgs.gov/earthquakes/eventpage/' + evId
                  : 'https://earthquake.usgs.gov/earthquakes/map/',
              ext: true,
              time: q.time,
            };
          });
          if (!items.length) throw new Error('no quakes >= M2.5');
          return { asOf: d.generatedAt, items: items };
        });
      },
    },
    {
      key: 'cosmos',
      name: 'COSMOS',
      source: 'NASA Exoplanet Archive · CNEOS · NOAA SWPC · wheretheiss.at',
      budgetMin: 60,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return Promise.all([
          getJSON('/api/exoplanets').catch(function () {
            return null;
          }),
          getJSON('/api/asteroids').catch(function () {
            return null;
          }),
          getJSON(
            'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
          ).catch(function () {
            return null;
          }),
          getJSON('https://api.wheretheiss.at/v1/satellites/25544').catch(
            function () {
              return null;
            },
          ),
        ]).then(function (res) {
          var items = [];
          var exo = res[0];
          if (exo && exo.confirmedPlanets) {
            items.push({
              t:
                exo.confirmedPlanets.toLocaleString('en-US') +
                ' confirmed exoplanets (NASA Exoplanet Archive)',
              href: 'https://exoplanetarchive.ipac.caltech.edu/',
              ext: true,
            });
          }
          var ast = res[1];
          if (ast && ast.approaches && ast.approaches.length) {
            var a = ast.approaches[0];
            items.push({
              t:
                'Next close approach: ' +
                a.des +
                ' · ' +
                a.cd +
                ' · ' +
                Number(a.distLd).toFixed(2) +
                ' lunar distances',
              href: 'https://cneos.jpl.nasa.gov/ca/',
              ext: true,
            });
          }
          var kp = res[2];
          if (kp && kp.length > 1) {
            var last = kp[kp.length - 1];
            // SWPC serves objects ({time_tag, Kp}) on this product; older
            // array rows ([time, Kp, ...]) are handled too.
            var kpVal = last && last.Kp != null ? last.Kp : last && last[1];
            var kpTime =
              last && last.time_tag ? last.time_tag + ' UTC' : last && last[0];
            if (kpVal != null) {
              items.push({
                t: 'Planetary K-index ' + kpVal + ' (NOAA SWPC, ' + kpTime + ')',
                href: 'https://www.swpc.noaa.gov/products/planetary-k-index',
                ext: true,
              });
            }
          }
          var iss = res[3];
          if (iss) {
            items.push({
              t:
                'ISS — alt ' +
                Math.round(iss.altitude) +
                ' km · ' +
                Math.round(iss.velocity).toLocaleString('en-US') +
                ' km/h · lat ' +
                Number(iss.latitude).toFixed(1) +
                ', lon ' +
                Number(iss.longitude).toFixed(1),
              href: 'https://spotthestation.nasa.gov/tracking_map.cfm',
              ext: true,
            });
          }
          if (!items.length) throw new Error('cosmos sources empty');
          return { asOf: new Date().toISOString(), items: items };
        });
      },
    },
    {
      key: 'launches',
      name: 'LAUNCHES',
      source: 'RocketLaunch.Live',
      budgetMin: 60,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON('https://fdo.rocketlaunch.live/json/launches/next/5').then(
          function (d) {
            var arr = d.result || d || [];
            var items = arr.slice(0, 5).map(function (l) {
              var when = l.sort_date
                ? new Date(Number(l.sort_date) * 1000).toISOString()
                : l.launch_description || '';
              return {
                t:
                  (l.name || 'Launch') +
                  (l.provider && l.provider.name
                    ? ' · ' + l.provider.name
                    : '') +
                  (l.sort_date ? '' : ' · ' + when),
                href: 'https://rocketlaunch.live/',
                ext: true,
                time: l.sort_date ? when : null,
              };
            });
            if (!items.length) throw new Error('no launches');
            return { asOf: new Date().toISOString(), items: items };
          },
        );
      },
    },
    {
      key: 'tech',
      name: 'TECH · HACKER NEWS',
      source: 'Hacker News front page (Algolia)',
      budgetMin: 30,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON(
          'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=12',
        ).then(function (d) {
          var items = (d.hits || []).map(function (h) {
            return {
              t: h.title + ' · ' + (h.points || 0) + ' pts',
              href:
                h.url || 'https://news.ycombinator.com/item?id=' + h.objectID,
              ext: true,
              time: h.created_at,
            };
          });
          if (!items.length) throw new Error('no HN hits');
          return { asOf: new Date().toISOString(), items: items };
        });
      },
    },
    {
      key: 'local',
      name: 'GILES COUNTY · LOCAL',
      source: 'Reality OS /api/regional-brief (place · weather · local news)',
      budgetMin: 30,
      refreshMs: 5 * 60 * 1000,
      load: function () {
        return getJSON(
          '/api/regional-brief?latitude=' +
            PEMBROKE.lat +
            '&longitude=' +
            PEMBROKE.lon,
        ).then(function (d) {
          var items = [];
          if (d.place && d.place.label) {
            items.push({ t: d.place.label, href: '/circle' });
          }
          if (d.weather) {
            items.push({
              t:
                'Local weather — ' +
                Math.round(d.weather.temperatureC * 1.8 + 32) +
                '°F · wind ' +
                Math.round(d.weather.windKph * 0.621) +
                ' mph',
              href: '/circle',
              time: d.weather.observedAt,
            });
          }
          (d.articles || []).slice(0, 8).forEach(function (a) {
            items.push({
              t: a.title + (a.source ? ' — ' + a.source : ''),
              href: a.url,
              ext: true,
              time: a.publishedAt || null,
            });
          });
          if (!d.articles || !d.articles.length) {
            items.push({
              t: 'Local news leg unavailable from this host right now — tap for the Inner Circle page',
              href: '/circle',
            });
          }
          return { asOf: d.retrievedAt, items: items };
        });
      },
    },
    {
      key: 'news',
      name: 'NEWS · GRADED (HOUSE)',
      source: 'House graded-news ledger · house-board.json',
      budgetMin: 48 * 60,
      refreshMs: 10 * 60 * 1000,
      load: function () {
        return getJSON('/house-board.json').then(function (d) {
          var n = d.sections.news;
          var items = (n.items || []).map(function (it) {
            return {
              t:
                it.headline +
                ' — graded ' +
                it.grade +
                (it.date ? ' · ' + it.date : '') +
                (it.outlet ? ' · ' + it.outlet : ''),
              href: '/command',
              title: it.comment || '',
            };
          });
          return { asOf: n.asOf, items: items };
        });
      },
    },
  ];

  // ---------------------------------------------------------------- build
  var CSS = [
    '#tw-root{--tw-lane-h:63px;position:sticky;top:0;z-index:9990;background:#0a0f16;color:#e8eef4;',
    'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;',
    'border-bottom:2px solid #ffd97a;box-shadow:0 4px 18px rgba(0,0,0,.5)}',
    '#tw-bar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;',
    'padding:5px 14px;border-bottom:1px solid #22344a;line-height:24px}',
    '#tw-bar .tw-brand{font-weight:700;letter-spacing:.12em;color:#ffd97a;font-size:14px}',
    '#tw-bar .tw-date{color:#c9d9e6;font-size:14.5px;font-weight:600}',
    '#tw-bar .tw-clock{font-size:19px;font-weight:700;color:#fff}',
    '#tw-bar .tw-clock small{font-size:12.5px;color:#c9d9e6;font-weight:600;letter-spacing:.08em}',
    '#tw-bar .tw-spacer{flex:1}',
    '#tw-bar button{background:#12202e;color:#cfe3f2;border:1px solid #2c4256;',
    'border-radius:999px;padding:4px 12px;font:inherit;font-size:13.5px;line-height:18px;cursor:pointer}',
    '#tw-bar button:hover{border-color:#ffd97a;color:#ffd97a}',
    '#tw-bar button:focus-visible{outline:2px solid #ffd97a;outline-offset:2px}',
    '#tw-nav{display:flex;gap:4px;flex-wrap:wrap;align-items:center}',
    '#tw-nav a{color:#c9d9e6;text-decoration:none;font-size:13.5px;font-weight:600;',
    'padding:2px 9px;border:1px solid #2c4256;border-radius:999px;line-height:20px}',
    '#tw-nav a:hover{border-color:#ffd97a;color:#ffd97a}',
    '#tw-nav a:focus-visible{outline:2px solid #ffd97a;outline-offset:2px}',
    '#tw-settings input:focus-visible{outline:2px solid #ffd97a;outline-offset:2px}',
    '#tw-settings{display:none;padding:10px 14px;border-bottom:1px solid #22344a;',
    'background:#0d1620;font-size:14.5px}',
    '#tw-settings.open{display:block}',
    '#tw-settings label{display:inline-block;margin:3px 12px 3px 0;cursor:pointer}',
    '#tw-settings .tw-note{color:#c9d9e6;font-size:13.5px;margin-top:6px}',
    '#tw-wall{max-height:calc(var(--tw-lane-h) * 6);overflow-y:auto;overscroll-behavior:contain;',
    'scrollbar-width:thin;scrollbar-color:#2c4256 transparent}',
    '@media (max-height:760px){#tw-wall{max-height:calc(var(--tw-lane-h) * 5)}}',
    '.tw-lane{height:var(--tw-lane-h);box-sizing:border-box;overflow:hidden;',
    'border-bottom:1px solid #1b2a3a;padding:4px 0 5px}',
    '.tw-lane-head{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;padding:0 14px;line-height:20px}',
    '.tw-lane-name{font-weight:700;font-size:16px;letter-spacing:.1em;color:#7dd3fc}',
    '.tw-lane-meta{font-size:15px;font-weight:600;color:#c9d9e6}',
    '.tw-stale{color:#0a0f16;background:#ffb454;border-radius:4px;padding:0 6px;',
    'font-weight:700;font-size:13px}',
    '.tw-view{overflow:hidden;white-space:nowrap;-webkit-mask-image:linear-gradient(90deg,transparent,#000 2.5%,#000 97.5%,transparent)}',
    '.tw-track{display:inline-block;white-space:nowrap;padding:2px 0 0;',
    'animation:tw-scroll linear infinite}',
    '.tw-view:hover .tw-track{animation-play-state:paused}',
    '@keyframes tw-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}',
    '.tw-item{display:inline-block;font-size:21px;font-weight:700;line-height:31px;color:#fff;',
    'text-decoration:underline;text-decoration-color:#ffd97a;',
    'text-decoration-thickness:2px;text-underline-offset:4px;padding:0 6px}',
    '.tw-item:hover{color:#ffd97a}',
    '.tw-item:focus-visible{outline:2px solid #ffd97a;outline-offset:2px;color:#ffd97a}',
    '.tw-sep{display:inline-block;color:#ffd97a;font-size:17px;padding:0 8px}',
    '.tw-item-time{font-size:16px;font-weight:600;color:#c9d9e6}',
    '@media (max-width:640px){#tw-root{--tw-lane-h:59px}.tw-item{font-size:18px;line-height:27px}',
    '#tw-bar .tw-clock{font-size:16px}',
    '.tw-lane-head{flex-wrap:nowrap}.tw-lane-name{flex:none}',
    '.tw-lane-meta{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}}',
  ].join('');

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  var root = $('div');
  root.id = 'tw-root';
  var bar = $('div');
  bar.id = 'tw-bar';
  var brand = $('span', 'tw-brand', 'SATWQ // TICKER WALL');
  var dateEl = $('span', 'tw-date', '');
  var spacer = $('span', 'tw-spacer');
  var clockEt = $('span', 'tw-clock');
  var clockUtc = $('span', 'tw-clock');
  var lanesBtn = $('button', null, 'Lanes ⚙');
  lanesBtn.type = 'button';
  var collapseBtn = $('button', null, 'Hide ▴');
  collapseBtn.type = 'button';
  // Phase 3.3c: a labeled Ambient entry in the bar itself, but only on
  // pages that actually provide an ambient overlay (#ambient). The
  // page's own delegated click handler opens it (see circle.html).
  var ambientBtn = null;
  if (document.getElementById('ambient')) {
    ambientBtn = $('button', null, '🌌 Ambient');
    ambientBtn.type = 'button';
    ambientBtn.id = 'tw-ambient-btn';
  }
  bar.appendChild(brand);
  var nav = document.createElement('nav');
  nav.id = 'tw-nav';
  nav.setAttribute('aria-label', 'Reality OS rooms');
  [
    ['⌂ Home', '/'],
    ['Command', '/command'],
    ['Circle', '/circle'],
    ['Bridge', '/bridge'],
    ['Helm', '/helm'],
    ['River', '/river'],
    ['Floor', '/floor'],
  ].forEach(function (pair) {
    var a = document.createElement('a');
    a.href = pair[1];
    a.textContent = pair[0];
    nav.appendChild(a);
  });
  bar.appendChild(nav);
  bar.appendChild(dateEl);
  bar.appendChild(spacer);
  bar.appendChild(clockEt);
  bar.appendChild(clockUtc);
  bar.appendChild(lanesBtn);
  if (ambientBtn) bar.appendChild(ambientBtn);
  bar.appendChild(collapseBtn);
  root.appendChild(bar);

  var settings = $('div');
  settings.id = 'tw-settings';
  root.appendChild(settings);

  var wall = $('div');
  wall.id = 'tw-wall';
  root.appendChild(wall);

  function tickClock() {
    var now = new Date();
    dateEl.textContent = fmtDateET(now);
    clockEt.innerHTML = '';
    clockEt.appendChild(document.createTextNode(fmtClock(now, ET_ZONE) + ' '));
    var s1 = $('small', null, 'ET');
    clockEt.appendChild(s1);
    clockUtc.innerHTML = '';
    clockUtc.appendChild(
      document.createTextNode(fmtClock(now, 'UTC') + ' '),
    );
    var s2 = $('small', null, 'UTC');
    clockUtc.appendChild(s2);
  }
  tickClock();
  setInterval(tickClock, 1000);

  // lane rows
  var laneState = {};
  LANES.forEach(function (lane) {
    var row = $('section', 'tw-lane');
    row.setAttribute('data-lane', lane.key);
    var head = $('div', 'tw-lane-head');
    var name = $('span', 'tw-lane-name', lane.name);
    var meta = $('span', 'tw-lane-meta', lane.source + ' · loading…');
    head.appendChild(name);
    head.appendChild(meta);
    var view = $('div', 'tw-view');
    var track = $('div', 'tw-track');
    view.appendChild(track);
    row.appendChild(head);
    row.appendChild(view);
    wall.appendChild(row);
    laneState[lane.key] = { lane: lane, row: row, meta: meta, track: track, asOf: null };
  });

  function renderLane(st, data) {
    st.asOf = data.asOf || st.asOf;
    st.track.innerHTML = '';
    var buildSet = function () {
      var frag = document.createDocumentFragment();
      data.items.forEach(function (it) {
        var a = document.createElement('a');
        a.className = 'tw-item';
        a.href = it.href || '#';
        if (it.ext) {
          a.target = '_blank';
          a.rel = 'noopener';
        }
        if (it.title) a.title = it.title;
        a.textContent = it.t;
        if (it.time) {
          var itd = new Date(it.time);
          var sameDay =
            !isNaN(itd.getTime()) &&
            fmtDateET(itd) === fmtDateET(new Date());
          // Skip the stamp when the item text already states the same
          // clock time (some feeds embed it, e.g. "8:00 PM EST").
          var clockPart = fmtET(it.time, false).replace(/ ET$/, '');
          if (it.t.indexOf(clockPart) < 0) {
            var tm = $(
              'span',
              'tw-item-time',
              ' · ' + fmtET(it.time, !sameDay),
            );
            a.appendChild(tm);
          }
        }
        frag.appendChild(a);
        frag.appendChild($('span', 'tw-sep', '◆'));
      });
      return frag;
    };
    st.track.appendChild(buildSet());
    var dupSet = buildSet();
    Array.prototype.forEach.call(dupSet.childNodes, function (n) {
      if (n.classList) n.classList.add('tw-dup');
    });
    st.track.appendChild(dupSet);
    var secs = Math.max(24, data.items.length * 7);
    st.track.style.animationDuration = secs + 's';
    updateMeta(st);
  }
  function updateMeta(st) {
    var lane = st.lane;
    var txt = lane.source;
    if (st.asOf) {
      txt += ' · as of ' + fmtET(st.asOf, true) + ' · ' + ageText(st.asOf);
      var ageMin = (Date.now() - new Date(st.asOf).getTime()) / 60000;
      st.meta.innerHTML = '';
      st.meta.appendChild(document.createTextNode(txt + ' '));
      if (ageMin > lane.budgetMin) {
        st.meta.appendChild($('span', 'tw-stale', 'STALE'));
      }
    } else {
      st.meta.textContent = txt + ' · loading…';
    }
  }
  function failLane(st, err) {
    if (st.asOf) {
      updateMeta(st);
      return;
    }
    renderLane(st, {
      asOf: null,
      items: [
        {
          t: st.lane.name + ' — source unavailable right now (' + err.message + ')',
          href: '#',
        },
      ],
    });
    st.meta.textContent = st.lane.source + ' · unavailable — retrying on the lane cadence';
  }
  LANES.forEach(function (lane) {
    var st = laneState[lane.key];
    var run = function () {
      lane
        .load()
        .then(function (data) {
          renderLane(st, data);
        })
        .catch(function (err) {
          failLane(st, err);
        });
    };
    run();
    setInterval(run, lane.refreshMs);
    setInterval(function () {
      updateMeta(st);
    }, 60000);
  });

  // settings + visibility
  function applyVisibility() {
    LANES.forEach(function (lane) {
      var st = laneState[lane.key];
      st.row.style.display =
        prefs.hidden.indexOf(lane.key) >= 0 ? 'none' : '';
    });
    wall.style.display = prefs.collapsed ? 'none' : '';
    collapseBtn.textContent = prefs.collapsed ? 'Show ▾' : 'Hide ▴';
  }
  LANES.forEach(function (lane) {
    var label = document.createElement('label');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = prefs.hidden.indexOf(lane.key) < 0;
    cb.addEventListener('change', function () {
      var i = prefs.hidden.indexOf(lane.key);
      if (cb.checked && i >= 0) prefs.hidden.splice(i, 1);
      if (!cb.checked && i < 0) prefs.hidden.push(lane.key);
      savePrefs();
      applyVisibility();
    });
    label.appendChild(cb);
    label.appendChild(document.createTextNode(' ' + lane.name));
    settings.appendChild(label);
  });
  var note = $(
    'div',
    'tw-note',
    'Lane choices are saved on this device. Every item is a link — tap to go to the source. Stamps are America/New_York; STALE means the lane outlived its freshness budget, and its age is shown.',
  );
  settings.appendChild(note);
  lanesBtn.addEventListener('click', function () {
    settings.classList.toggle('open');
  });
  collapseBtn.addEventListener('click', function () {
    prefs.collapsed = !prefs.collapsed;
    savePrefs();
    applyVisibility();
  });
  applyVisibility();

  // mount at the very top of the page
  function mount() {
    if (document.body) {
      document.body.insertBefore(root, document.body.firstChild);
    } else {
      document.addEventListener('DOMContentLoaded', mount);
    }
  }
  mount();
})();
