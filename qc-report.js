/* Ether 3.5.7 - Quality Control snapshots and pre-trade gate. */
(() => {
  'use strict';
  if (window.EtherQC) return;

  const KEY = 'ether_qc_trades';
  const SETTINGS_KEY = 'ether_qc_settings';
  const INTERVAL = 120000;
  const BREAKEVEN = 52.1;
  const LIMIT = 200;
  let data = null;
  let settings = { autoShow: true, autoSave: true };
  let nextAt = Date.now() + INTERVAL;
  let lastSnapshot = null;
  let dismissed = false;
  let minimized = false;
  let dragged = false;
  let sequence = 0;
  const pendingSaves = new Map();

  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (s && typeof s === 'object') {
      settings.autoShow = s.autoShow !== false;
      settings.autoSave = s.autoSave !== false;
    }
  } catch (e) {}

  const pad = n => String(n).padStart(2, '0');
  function dayOf(time = Date.now()) {
    const d = new Date(time);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function pairKey(pair) {
    return String(pair || '').replace(/[+-]?\s*\d+(?:[.,]\d+)?\s*%/g, '').toUpperCase().replace(/[^A-Z0-9#]/g, '') || 'UNKNOWN';
  }
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  function outcome(v) {
    const s = String(v == null ? '' : v).trim().toUpperCase();
    if (['WIN', 'WON', 'W'].includes(s)) return 'WIN';
    if (['LOSS', 'LOSE', 'LOST', 'L'].includes(s)) return 'LOSS';
    if (['TIE', 'DRAW', 'D'].includes(s)) return 'TIE';
    return null;
  }
  function direction(v) {
    const s = String(v || '').toUpperCase();
    if (/\b(BUY|CALL|HIGHER|UP)\b/.test(s)) return 'BUY';
    if (/\b(SELL|PUT|LOWER|DOWN)\b/.test(s)) return 'SELL';
    return null;
  }
  function currentZone() {
    try {
      if (typeof getEtherTradingLocation === 'function') return getEtherTradingLocation() || 'unassigned';
    } catch (e) {}
    return 'unassigned';
  }
  function zoneLabel(z) {
    try { if (typeof etherLocationLabel === 'function') return etherLocationLabel(z); } catch (e) {}
    return z || 'unassigned';
  }
  function currentPair() {
    try { if (typeof state !== 'undefined' && state.pair) return state.pair; } catch (e) {}
    return '';
  }

  function emptyDay(day) {
    return { day, trades: [], seenDom: [], resetAt: 0, zoneBaseline: {} };
  }
  function load() {
    const day = dayOf();
    if (!data) {
      try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
      if (!data || typeof data !== 'object' || !data.days || typeof data.days !== 'object') data = { day, days: {} };
    }
    if (data.day !== day || !data.days[day]) {
      data = { day, days: { [day]: emptyDay(day) } };
    }
    const d = data.days[day];
    if (!Array.isArray(d.trades)) d.trades = [];
    if (!Array.isArray(d.seenDom)) d.seenDom = [];
    if (!d.zoneBaseline || typeof d.zoneBaseline !== 'object') d.zoneBaseline = {};
    return d;
  }
  function persist() {
    const d = load();
    d.trades.sort((a, b) => a.time - b.time);
    if (d.trades.length > LIMIT) d.trades = d.trades.slice(-LIMIT);
    if (d.seenDom.length > 1000) d.seenDom = d.seenDom.slice(-1000);
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  function estimatePnl(result, stake, payout) {
    if (stake === null) return 0;
    if (result === 'WIN') return stake * (payout !== null ? payout : 92) / 100;
    if (result === 'LOSS') return -stake;
    return 0;
  }

  function matchTrade(d, t, source) {
    let best = null;
    let distance = Infinity;
    for (const old of d.trades) {
      if (old.source !== source || old.merged) continue;
      // A new Ether outcome after a reset belongs to the new QC window.
      if (old.excluded && t.source === 'ether') continue;
      if (old.excluded && t.source === 'pocket-option' && t.stamp && t.time > d.resetAt) continue;
      if (pairKey(old.pair) !== pairKey(t.pair) || old.outcome !== t.outcome) continue;
      if (old.stake !== null && t.stake !== null && Math.abs(old.stake - t.stake) > 0.01) continue;
      if (old.direction && t.direction && old.direction !== t.direction) continue;
      const diff = Math.abs(old.time - t.time);
      const score = diff + (old.excluded ? 240000 : 0);
      if (diff <= 120000 && score < distance) { best = old; distance = score; }
    }
    return best;
  }

  function mergeInto(old, t) {
    old.merged = true;
    old.source = 'merged';
    if (t.source === 'pocket-option') {
      old.domId = t.domId;
      if (t.stake !== null) old.stake = t.stake;
      if (t.payout !== null) old.payout = t.payout;
      if (t.pnl !== null && t.pnl !== undefined) old.pnl = t.pnl;
    } else {
      old.etherId = t.etherId;
      old.zone = t.zone || old.zone;
    }
    if (!old.direction && t.direction) old.direction = t.direction;
    return old;
  }

  function recordTradeOutcome(input, pairArg, details) {
    let t = input;
    if (typeof input === 'string') t = Object.assign({ outcome: input, pair: pairArg }, details || {});
    if (!t || typeof t !== 'object') return null;
    const result = outcome(t.outcome || t.result || t.virtualResult);
    if (!result) return null;
    const d = load();
    const etherId = t.id ? String(t.id) : null;
    if (etherId && d.trades.some(x => x.etherId === etherId)) return null;
    const stake = num(t.stake != null ? t.stake : t.amount);
    const payout = num(t.payout);
    const time = num(t.time) || Date.now();
    const trade = {
      id: 'ether-' + (etherId || (time + '-' + (++sequence) + '-' + Math.random().toString(36).slice(2, 7))),
      etherId,
      time,
      pair: pairKey(t.pair),
      direction: direction(t.direction || t.action),
      stake,
      payout,
      outcome: result,
      pnl: num(t.pnl) !== null ? num(t.pnl) : estimatePnl(result, stake, payout),
      zone: t.zone || t.location || currentZone(),
      source: 'ether',
      merged: false
    };
    const existing = matchTrade(d, trade, 'pocket-option');
    const saved = existing ? mergeInto(existing, trade) : trade;
    if (!existing) d.trades.push(trade);
    persist();
    updateCard();
    return saved;
  }

  function tokens(el) {
    const out = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const s = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
      if (s) out.push(s);
    }
    return out;
  }

  function moneyValues(text) {
    const result = [];
    const re = /([+\-−])?\s*([$€£])\s*([+\-−])?\s*(\d+(?:[,\u00a0\u202f ]\d{3})*(?:\.\d+)?)|([+\-−])?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*([$€£])/g;
    let m;
    while ((m = re.exec(text))) {
      const raw = m[4] !== undefined ? m[4] : m[6];
      const sign = m[4] !== undefined ? (m[1] || m[3] || '') : (m[5] || '');
      let value = Number(raw.replace(/[,\u00a0\u202f ]/g, ''));
      if (sign === '-' || sign === '−') value = -value;
      if (Number.isFinite(value)) result.push({ value, sign });
    }
    return result;
  }

  function openedTab(el) {
    const container = el.closest('.deals, [class*="deals"], .widget-slot, [class*="right-widget"]');
    if (!container) return false;
    let root = container;
    while (root.parentElement && root.parentElement !== document.body && !root.matches('.deals, .widget-slot, .right-widget-container')) root = root.parentElement;
    const selected = root.querySelectorAll('[aria-selected="true"], .active, [class*="--active"], [class*="tab-active"], .selected');
    for (const tab of selected) {
      const text = (tab.textContent || '').trim();
      if (/^(opened|open|opened trades|open trades|active trades)$/i.test(text)) return true;
    }
    return false;
  }

  function parseDomItem(el) {
    const parts = tokens(el);
    const text = parts.join(' ');
    if (!text || text.length > 1000) return null;

    let pairText = '';
    const pairEl = el.querySelector('[class*="pair"], [class*="symbol"], [class*="asset"], .item-row:first-of-type a');
    if (pairEl) pairText = (pairEl.textContent || '').trim();
    let pair = null;
    const candidates = [pairText, ...parts].filter(Boolean);
    for (const c of candidates) {
      let m = c.match(/\b([A-Z]{2,6})\s*\/\s*([A-Z]{2,6})(?:\s*\(?OTC\)?)?/i);
      if (m) { pair = m[0]; break; }
      m = c.match(/\b(EURUSD|GBPUSD|USDJPY|AUDUSD|USDCAD|USDCHF|NZDUSD|EURJPY|GBPJPY|EURGBP|AUDJPY|BTCUSD|ETHUSD|XAUUSD)(?:\s+OTC)?\b/i);
      if (m) { pair = m[0]; break; }
    }
    if (!pair && pairText && /[A-Za-z]/.test(pairText) && pairText.length <= 40) pair = pairText;
    if (!pair) return null;

    const stakeEl = el.querySelector('[class*="stake"], [class*="amount"], [class*="investment"], .item-row:last-of-type > div:first-of-type');
    const resultEl = el.querySelector('[class*="profit"], [class*="return"], [class*="result"], [class*="win"], [class*="loss"]');
    const allMoney = [];
    for (const p of parts) allMoney.push(...moneyValues(p));

    let stakeMoney = stakeEl ? moneyValues(stakeEl.textContent || '') : [];
    let resultMoney = resultEl && resultEl !== stakeEl ? moneyValues(resultEl.textContent || '') : [];
    let stake = stakeMoney.length ? Math.abs(stakeMoney[0].value) : (allMoney.length ? Math.abs(allMoney[0].value) : null);
    let ret = resultMoney.length ? resultMoney[0] : (allMoney.length >= 2 ? allMoney[allMoney.length - 1] : null);

    const explicitText = String(el.getAttribute('data-result') || el.getAttribute('data-status') || '');
    let result = outcome(explicitText);
    if (!result) {
      const word = parts.find(p => /^(WIN|WON|LOSS|LOST|TIE|DRAW)$/i.test(p));
      if (word) result = outcome(word);
    }
    if (!result && !ret) return null; // Open trades usually have no settlement value.

    let pnl = null;
    if (ret) {
      const cls = resultEl ? String(resultEl.className || '').toLowerCase() : '';
      const isProfit = /profit/.test(cls) && !/return/.test(cls);
      if (!result) {
        if (ret.value < 0 || ret.value === 0) result = 'LOSS';
        else if (isProfit) result = 'WIN';
        else if (stake !== null && Math.abs(ret.value - stake) < 0.001 && ret.sign !== '+') result = 'TIE';
        else result = 'WIN';
      }
      if (result === 'LOSS') pnl = ret.value < 0 ? ret.value : -(stake || 0);
      else if (result === 'TIE') pnl = 0;
      else if (isProfit || ret.sign === '+' && stake !== null && ret.value < stake) pnl = ret.value;
      else if (stake !== null && ret.value >= stake) pnl = ret.value - stake;
      else pnl = ret.value;
    }
    if (!result) return null;

    const payoutMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
    const payout = payoutMatch ? Number(payoutMatch[1]) : null;
    if (pnl === null) pnl = estimatePnl(result, stake, payout);

    const timeEl = el.querySelector('time, [class*="time"], [class*="date"]');
    const timeText = (timeEl && (timeEl.getAttribute('datetime') || timeEl.textContent)) || text;
    const tm = String(timeText).match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b/);
    let time = Date.now();
    let stamp = '';
    if (tm) {
      const d = new Date();
      d.setHours(Number(tm[1]), Number(tm[2]), Number(tm[3] || 0), 0);
      time = d.getTime();
      stamp = tm[0];
    }

    let dir = direction(el.getAttribute('data-direction') || el.getAttribute('data-action'));
    if (!dir) {
      for (const p of parts) { dir = direction(p); if (dir) break; }
    }
    if (!dir) {
      const dirEl = el.querySelector('[class*="call"], [class*="put"], [class*="buy"], [class*="sell"], [class*="arrow-up"], [class*="arrow-down"]');
      if (dirEl) {
        const c = String(dirEl.getAttribute('class') || '').toLowerCase();
        if (/call|buy|arrow-up/.test(c)) dir = 'BUY';
        else if (/put|sell|arrow-down/.test(c)) dir = 'SELL';
      }
    }

    const brokerId = el.getAttribute('data-id') || el.getAttribute('data-deal-id') || el.getAttribute('data-trade-id');
    return {
      time, stamp, brokerId,
      pair: pairKey(pair),
      direction: dir,
      stake, payout,
      outcome: result,
      pnl: Math.round((pnl || 0) * 100) / 100,
      zone: currentZone(),
      source: 'pocket-option',
      merged: false
    };
  }

  function collectDom() {
    const d = load();
    if (!document.body) return 0;
    const selector = '.deals-list__item, [class*="deals-list__item"], [class*="closed-trades"] [class*="item"], [class*="closed-trade"], [class*="closed"] [class*="item"], [class*="closed"] tr';
    const elements = [...document.querySelectorAll(selector)].filter(el => {
      if (el.closest('#ether-card, #ether-qc-panel')) return false;
      if (el.closest('[class*="opened"], [class*="open-trades"]')) return false;
      return true;
    });
    const items = elements.filter(el => !elements.some(other => other !== el && el.contains(other)));
    const occurrences = new Map();
    const parsed = [];
    for (const el of items) {
      if (openedTab(el)) continue;
      const t = parseDomItem(el);
      if (!t) continue;
      const base = t.brokerId ? 'id:' + t.brokerId :
        [d.day, t.pair, t.stamp, t.stake, t.outcome, t.pnl, t.direction || ''].join('|');
      const count = occurrences.get(base) || 0;
      occurrences.set(base, count + 1);
      t.domId = base + '#' + count;
      parsed.push(t);
    }

    // Pocket Option lists the newest deals first.
    if (parsed.length > 1 && parsed[0].time >= parsed[parsed.length - 1].time) parsed.reverse();
    let added = 0;
    const seen = new Set(d.seenDom);
    for (const t of parsed) {
      if (seen.has(t.domId)) continue;
      seen.add(t.domId);
      d.seenDom.push(t.domId);
      const existing = matchTrade(d, t, 'ether');
      if (existing) mergeInto(existing, t);
      else {
        t.id = 'po-' + t.domId;
        // The broker panel does not identify the zone in which a manual trade was opened.
        t.zone = 'unassigned';
        d.trades.push(t);
      }
      added++;
    }
    if (added) persist();
    return added;
  }

  function summarize(trades) {
    let wins = 0, losses = 0, ties = 0, netPnL = 0;
    for (const t of trades) {
      if (t.outcome === 'WIN') wins++;
      else if (t.outcome === 'LOSS') losses++;
      else if (t.outcome === 'TIE') ties++;
      netPnL += Number(t.pnl) || 0;
    }
    let consecutiveLosses = 0;
    for (let i = trades.length - 1; i >= 0; i--) {
      if (trades[i].outcome === 'TIE') continue;
      if (trades[i].outcome === 'LOSS') consecutiveLosses++;
      else break;
    }
    const decided = wins + losses;
    return {
      total: trades.length, wins, losses, ties,
      winRate: decided ? wins / decided * 100 : 0,
      netPnL: Math.round(netPnL * 100) / 100,
      consecutiveLosses
    };
  }

  function blocked(s) {
    return (s.wins + s.losses >= 4 && s.winRate < 45) || s.consecutiveLosses >= 2;
  }
  function pct(v) { return Number((Number(v) || 0).toFixed(1)); }
  function group(trades, fn) {
    const groups = Object.create(null);
    for (const t of trades) {
      const k = fn(t);
      if (!k) continue;
      if (!groups[k]) groups[k] = [];
      groups[k].push(t);
    }
    const out = {};
    for (const k of Object.keys(groups)) {
      out[k] = summarize(groups[k]);
      out[k].status = blocked(out[k]) ? 'BLOCKED' : 'PASS';
    }
    return out;
  }

  function locationStats() {
    try {
      if (typeof rolloverEtherLocationDay === 'function') rolloverEtherLocationDay();
      if (typeof loadEtherLocationStore === 'function') return loadEtherLocationStore().locations || {};
    } catch (e) {}
    return {};
  }

  function compute(pair, zone) {
    const d = load();
    const trades = d.trades.filter(t => !t.excluded).slice().sort((a, b) => a.time - b.time);
    const summary = summarize(trades);
    const decided = trades.filter(t => t.outcome === 'WIN' || t.outcome === 'LOSS');
    const last = decided.slice(-10);
    const rolling = summarize(last);
    const pairs = group(trades, t => pairKey(t.pair));
    const directions = group(trades, t => t.direction || null);
    const zones = group(trades.filter(t => t.zone && t.zone !== 'unassigned'), t => t.zone);
    const locations = locationStats();

    for (const [key, s] of Object.entries(locations)) {
      if (!s || key === 'unassigned') continue;
      const base = d.zoneBaseline[key] || { wins: 0, losses: 0 };
      const totalW = Number(s.dayWins != null ? s.dayWins : s.wins) || 0;
      const totalL = Number(s.dayLosses != null ? s.dayLosses : s.losses) || 0;
      const wins = Math.max(0, totalW - (Number(base.wins) || 0));
      const losses = Math.max(0, totalL - (Number(base.losses) || 0));
      if (!zones[key] && wins + losses === 0 && !s.stopped) continue;
      const tagged = zones[key] || summarize([]);
      // Location statistics and tagged trades describe overlapping trades; do not add them together.
      const useLocation = wins + losses >= tagged.wins + tagged.losses;
      const z = Object.assign({}, tagged, {
        wins: useLocation ? wins : tagged.wins,
        losses: useLocation ? losses : tagged.losses,
        consecutiveLosses: useLocation ? (Number(s.consecutiveLosses) || 0) : tagged.consecutiveLosses,
        cooldownUntil: Number(s.cooldownUntil) || 0
      });
      z.total = z.wins + z.losses + z.ties;
      z.winRate = z.wins + z.losses ? z.wins / (z.wins + z.losses) * 100 : 0;
      z.status = s.stopped || z.cooldownUntil > Date.now() || blocked(z) ? 'BLOCKED' : 'PASS';
      zones[key] = z;
    }

    const activePair = pairKey(pair || currentPair());
    const activeZone = zone || currentZone();
    const p = pairs[activePair];
    let verdict = 'ALLOW';
    let allowed = true;
    let reason = 'QC: allowed';
    if (last.length >= 6 && rolling.winRate < 45) {
      verdict = 'HOLD'; allowed = false;
      reason = 'QC Hold: last 10 WR ' + pct(rolling.winRate) + '% (< 45%)';
    } else if (p && blocked(p)) {
      verdict = 'HOLD'; allowed = false;
      reason = 'QC: ' + activePair + ' blocked (' + p.wins + 'W/' + p.losses + 'L, ' + pct(p.winRate) + '%)';
    } else if (last.length >= 6 && rolling.winRate < BREAKEVEN) {
      verdict = 'CAUTION';
      reason = 'QC Caution: last 10 WR ' + pct(rolling.winRate) + '% (below 52.1% breakeven)';
    }

    return Object.assign({}, summary, {
      timestamp: Date.now(),
      day: d.day,
      resetAt: d.resetAt,
      breakeven: BREAKEVEN,
      rolling10WinRate: rolling.winRate,
      rolling10Count: last.length,
      pairs, zones, directions,
      trades,
      activePair: activePair === 'UNKNOWN' ? '' : activePair,
      activeZone,
      decision: { allowed, verdict, reason, pair: activePair, zone: activeZone }
    });
  }

  function evaluatePreTradeQC(pair, zone) {
    try { collectDom(); } catch (e) { console.warn('Ether QC collection:', e); }
    return compute(pair, zone).decision;
  }

  function money(v) {
    const n = Number(v) || 0;
    return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function timeLabel(t, full) {
    try {
      return new Intl.DateTimeFormat('en-GB', Object.assign({
        timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
      }, full ? { year: 'numeric', month: '2-digit', day: '2-digit' } : {})).format(new Date(t));
    } catch (e) { return new Date(t).toLocaleString(); }
  }
  function countdown() {
    const s = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
    return Math.floor(s / 60) + ':' + pad(s % 60);
  }

  function equityChart(trades) {
    const recent = trades.slice(-50);
    const w = 640, h = 210, left = 48, right = 16, top = 18, bottom = 30;
    const hasMoney = recent.some(t => t.stake !== null && t.stake !== undefined);
    let cumulative = 0;
    const values = [0];
    for (const t of recent) {
      cumulative += hasMoney ? (Number(t.pnl) || 0) : (t.outcome === 'WIN' ? 1 : t.outcome === 'LOSS' ? -1 : 0);
      values.push(cumulative);
    }
    let min = Math.min(0, ...values), max = Math.max(0, ...values);
    if (min === max) { min = -1; max = 1; }
    const x = i => left + (values.length === 1 ? 0 : i / (values.length - 1)) * (w - left - right);
    const y = v => top + (max - v) / (max - min) * (h - top - bottom);
    let segments = '';
    for (let i = 1; i < values.length; i++) {
      const t = recent[i - 1];
      const color = t.outcome === 'WIN' ? '#2fbf71' : t.outcome === 'LOSS' ? '#ef4d4d' : '#8a93a6';
      const label = timeLabel(t.time) + ' ' + t.pair + ' ' + t.outcome + ' · cumulative ' + (hasMoney ? money(values[i]) : values[i]);
      segments += '<line x1="' + x(i - 1).toFixed(1) + '" y1="' + y(values[i - 1]).toFixed(1) + '" x2="' + x(i).toFixed(1) + '" y2="' + y(values[i]).toFixed(1) + '" stroke="' + color + '" stroke-width="2.5"><title>' + esc(label) + '</title></line>' +
        '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(values[i]).toFixed(1) + '" r="3" fill="' + color + '"><title>' + esc(label) + '</title></circle>';
    }
    const fmt = v => hasMoney ? money(v) : String(v);
    return '<svg class="chart" data-chart="equity" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Cumulative equity curve">' +
      '<line x1="' + left + '" x2="' + (w - right) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" stroke="#8a93a6" stroke-dasharray="5 4"/>' +
      '<text x="' + (left - 6) + '" y="' + (y(0) + 4).toFixed(1) + '" text-anchor="end">0</text>' +
      '<text x="' + (w-right) + '" y="12" text-anchor="end">High ' + esc(fmt(max)) + '</text>' +
      '<text x="' + left + '" y="' + (h - 12) + '">Low ' + esc(fmt(min)) + '</text>' +
      '<text x="' + (w - right) + '" y="' + (h - 12) + '" text-anchor="end">' + recent.length + ' trades</text>' +
      segments +
      (!recent.length ? '<text x="320" y="100" text-anchor="middle">No closed trades yet</text>' : '') +
      '</svg>';
  }

  function rateChart(snapshot) {
    const rows = [];
    for (const [k, v] of Object.entries(snapshot.pairs)) rows.push({ label: k, type: 'Pair', s: v });
    for (const [k, v] of Object.entries(snapshot.zones)) rows.push({ label: zoneLabel(k), type: 'Zone', s: v });
    const w = 640, left = 150, right = 100, rowH = 27, top = 24;
    const h = top + Math.max(1, rows.length) * rowH + 12;
    const plot = w - left - right;
    const bx = left + plot * BREAKEVEN / 100;
    let body = '';
    rows.forEach((r, i) => {
      const y = top + i * rowH;
      const color = r.s.status === 'BLOCKED' ? '#ef4d4d' : r.s.winRate >= BREAKEVEN ? '#2fbf71' : '#e6b34d';
      const label = r.type + ': ' + r.label;
      body += '<g><title>' + esc(label + ' — ' + pct(r.s.winRate) + '% (' + r.s.wins + 'W/' + r.s.losses + 'L) ' + r.s.status) + '</title>' +
        '<text x="' + (left - 8) + '" y="' + (y + 13) + '" text-anchor="end">' + esc(label.length > 23 ? label.slice(0, 22) + '…' : label) + '</text>' +
        '<rect x="' + left + '" y="' + y + '" width="' + plot + '" height="17" rx="3" fill="#182132"/>' +
        '<rect x="' + left + '" y="' + y + '" width="' + (plot * r.s.winRate / 100).toFixed(1) + '" height="17" rx="3" fill="' + color + '"/>' +
        '<text x="' + (left + plot + 8) + '" y="' + (y + 13) + '">' + pct(r.s.winRate) + '% </text>' +
        '<text x="' + (w - 4) + '" y="' + (y + 13) + '" text-anchor="end" style="fill:' + color + '">' + r.s.status + '</text></g>';
    });
    if (!rows.length) body = '<text x="320" y="40" text-anchor="middle">No pair or zone data yet</text>';
    return '<svg class="chart" data-chart="win-rates" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Win rate by pair and zone">' +
      body + '<line x1="' + bx.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y1="16" y2="' + (h - 8) + '" stroke="#E8EDF7" stroke-dasharray="4 4"/>' +
      '<text x="' + bx.toFixed(1) + '" y="11" text-anchor="middle">52.1% breakeven</text></svg>';
  }

  function buildQCHtmlDocument(snapshot) {
    const s = snapshot || buildSnapshot();
    const verdict = s.decision.verdict;
    const colors = { ALLOW: '#2fbf71', CAUTION: '#e6b34d', HOLD: '#ef4d4d' };
    const color = colors[verdict] || colors.ALLOW;
    const kpi = (label, value, sub) => '<div class="kpi"><div class="muted">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="muted">' + esc(sub || '') + '</div></div>';
    const tag = status => '<span class="tag ' + (status === 'BLOCKED' ? 'bad' : 'good') + '">' + esc(status) + '</span>';
    const pairRows = Object.entries(s.pairs).map(([k, p]) =>
      '<tr><td>' + esc(k) + '</td><td>' + p.wins + 'W / ' + p.losses + 'L</td><td>' + pct(p.winRate) + '%</td><td>' + p.consecutiveLosses + 'L</td><td>' + tag(p.status) + '</td></tr>').join('');
    const zoneRows = Object.entries(s.zones).map(([k, p]) =>
      '<tr><td>' + esc(zoneLabel(k)) + '</td><td>' + p.wins + 'W / ' + p.losses + 'L</td><td>' + pct(p.winRate) + '%</td><td>' + p.consecutiveLosses + 'L</td><td>' + tag(p.status) + '</td></tr>').join('');
    const dirRows = ['BUY', 'SELL'].map(k => {
      const p = s.directions[k] || summarize([]);
      return '<tr><td>' + k + '</td><td>' + p.wins + 'W / ' + p.losses + 'L</td><td>' + pct(p.winRate) + '%</td><td>' + esc(money(p.netPnL)) + '</td></tr>';
    }).join('');
    const recent = s.trades.slice(-15).reverse().map(t =>
      '<tr><td>' + esc(timeLabel(t.time)) + '</td><td>' + esc(t.pair) + '</td><td>' + esc(t.direction || '—') + '</td><td>' +
      (t.stake === null || t.stake === undefined ? '—' : esc(money(t.stake))) + '</td><td class="' +
      (t.outcome === 'WIN' ? 'good' : t.outcome === 'LOSS' ? 'bad' : '') + '">' + esc(t.outcome) + '</td></tr>').join('');
    const table = (headers, rows) => '<div class="scroll"><table><thead><tr>' + headers.map(h => '<th>' + h + '</th>').join('') +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="' + headers.length + '" class="muted">No data yet</td></tr>') + '</tbody></table></div>';

    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>ETHER 3.5.7 — Quality Control Snapshot</title><style>' +
      '*{box-sizing:border-box}body{margin:0;padding:16px;background:#070b12;color:#E8EDF7;font:13px/1.4 Arial,sans-serif}' +
      'header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #263044;padding-bottom:12px;margin-bottom:12px}' +
      'h1{font-size:18px;margin:0 0 5px;color:#e6b34d}h2{font-size:14px;margin:18px 0 8px}.muted{color:#8a93a6;font-size:11px}' +
      '.badge{display:inline-block;padding:5px 10px;border-radius:20px;font-weight:bold;color:#070b12;background:' + color + '}' +
      '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:8px}.kpi,section{background:#0d1424;border:1px solid #263044;border-radius:8px;padding:10px}' +
      'section{margin-top:10px}section h2{margin-top:0}.value{font-size:19px;font-weight:bold;margin:4px 0}' +
      'svg.chart{display:block;width:100%;height:auto}svg text{fill:#aeb8ca;font-size:11px;font-family:Arial,sans-serif}' +
      '.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:6px;border-bottom:1px solid #263044;white-space:nowrap}' +
      'th{color:#8a93a6;font-weight:normal}.good{color:#2fbf71}.bad{color:#ef4d4d}.tag{font-weight:bold;font-size:11px}' +
      '</style></head><body><header><div><h1>ETHER 3.5.7 — Quality Control Snapshot</h1><div class="muted">' +
      esc(timeLabel(s.timestamp, true)) + ' (Asia/Manila)</div><div style="margin-top:6px">' + esc(s.decision.reason) + '</div></div>' +
      '<div style="text-align:right"><span class="badge">' + esc(verdict) + '</span><div class="muted" style="margin-top:6px">Next auto-snapshot: <span id="qc-countdown" data-next="' +
      nextAt + '">' + esc(countdown()) + '</span></div></div></header>' +
      '<div class="kpis">' +
      kpi('Total Trades', s.total, s.ties + ' ties') +
      kpi('Win Rate', pct(s.winRate) + '%', (s.winRate >= BREAKEVEN ? 'At or above' : 'Below') + ' 52.1% breakeven') +
      kpi('Net W/L & Est. PnL', (s.wins - s.losses > 0 ? '+' : '') + (s.wins - s.losses), s.wins + 'W / ' + s.losses + 'L · ' + money(s.netPnL)) +
      kpi('Rolling Last-10 WR', pct(s.rolling10WinRate) + '%', s.rolling10Count + ' non-tie trades') +
      kpi('Active Zone', zoneLabel(s.activeZone), s.activePair || 'No active pair') +
      '</div><section><h2>Cumulative Equity / W-L</h2>' + equityChart(s.trades) + '</section>' +
      '<section><h2>Win Rate by Pair &amp; Zone</h2>' + rateChart(s) + '</section>' +
      '<section><h2>Per-pair QC</h2>' + table(['Pair', 'W/L', 'WR%', 'Streak', 'QC Status'], pairRows) + '</section>' +
      '<section><h2>Zones</h2>' + table(['Zone', 'W/L', 'WR%', 'Streak', 'QC Status'], zoneRows) + '</section>' +
      '<section><h2>Direction</h2>' + table(['Direction', 'W/L', 'WR%', 'Est. PnL'], dirRows) + '</section>' +
      '<section><h2>Recent Trades</h2>' + table(['Time', 'Pair', 'Direction', 'Stake', 'Outcome'], recent) + '</section>' +
      '<script>(function(){var e=document.getElementById("qc-countdown");if(!e)return;function u(){var s=Math.max(0,Math.ceil((Number(e.getAttribute("data-next"))-Date.now())/1000));e.textContent=Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}u();setInterval(u,1000);})();<\/script>' +
      '</body></html>';
  }

  function buildSnapshot() {
    try { collectDom(); } catch (e) { console.warn('Ether QC collection:', e); }
    lastSnapshot = compute(currentPair(), currentZone());
    return lastSnapshot;
  }

  function saveReport() {
    const snapshot = buildSnapshot();
    const html = buildQCHtmlDocument(snapshot);
    const id = 'qc-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    return new Promise(resolve => {
      const timeout = setTimeout(() => {
        pendingSaves.delete(id);
        setNotice('Could not save QC report: no response');
        resolve({ ok: false, reason: 'timeout' });
      }, 15000);
      pendingSaves.set(id, result => {
        clearTimeout(timeout);
        pendingSaves.delete(id);
        setNotice(result && result.ok ? 'Saved ' + result.filename : 'Could not save QC report: ' + ((result && result.reason) || 'unknown error'));
        resolve(result || { ok: false });
      });
      window.postMessage({ type: 'ether-qc-save', action: 'save-qc-report', id, html, time: snapshot.timestamp }, '*');
    });
  }

  window.addEventListener('message', e => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const m = e.data;
    if (!m || m.type !== 'ether-qc-save-result' || !pendingSaves.has(m.id)) return;
    pendingSaves.get(m.id)(m.result);
  });

  function setNotice(text) {
    const panel = document.getElementById('ether-qc-panel');
    const el = panel && panel.querySelector('.qc-notice');
    if (el) el.textContent = text;
  }

  function overlap(a, b) {
    const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return w * h;
  }

  function positionPanel(panel) {
    if (dragged) return;
    const card = document.getElementById('ether-card');
    const cr = card ? card.getBoundingClientRect() : null;
    let width = Math.min(560, window.innerWidth - 16);
    if (cr) {
      const leftSpace = cr.left - 20;
      const rightSpace = window.innerWidth - cr.right - 20;
      const available = Math.max(leftSpace, rightSpace);
      if (available >= 320 && available < width) width = Math.floor(available);
    }
    panel.style.width = width + 'px';
    const height = panel.offsetHeight || Math.min(650, window.innerHeight - 24);
    const candidates = [];
    if (cr) {
      candidates.push([cr.left - width - 12, cr.top], [cr.right + 12, cr.top]);
    }
    candidates.push([12, 12], [12, window.innerHeight - height - 12], [window.innerWidth - width - 12, 12]);
    const obstacles = [...document.querySelectorAll('.btn-call, .btn-put, [data-qa="call-button"], [data-qa="put-button"], [data-test="call"], [data-test="put"]')]
      .filter(el => !el.closest('#ether-card, #ether-qc-panel')).map(el => el.getBoundingClientRect());
    let best = null;
    candidates.forEach(([x, y], index) => {
      const left = Math.max(8, Math.min(x, window.innerWidth - width - 8));
      const top = Math.max(8, Math.min(y, window.innerHeight - height - 8));
      const rect = { left, top, right: left + width, bottom: top + height };
      let score = index;
      for (const o of obstacles) score += overlap(rect, o) * 100;
      if (cr) score += overlap(rect, cr) * 10;
      if (!best || score < best.score) best = { left, top, score };
    });
    panel.style.left = best.left + 'px';
    panel.style.top = best.top + 'px';
  }

  function button(label, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'padding:4px 7px;border:1px solid #3a465c;border-radius:5px;background:#111a2b;color:#E8EDF7;font-size:11px;cursor:pointer';
    b.onclick = action;
    return b;
  }

  function createPanel() {
    let panel = document.getElementById('ether-qc-panel');
    if (panel || !document.body) return panel;
    panel = document.createElement('div');
    panel.id = 'ether-qc-panel';
    panel.style.cssText = 'position:fixed;z-index:99998;width:560px;max-width:calc(100vw - 16px);height:min(720px,calc(100vh - 24px));display:none;flex-direction:column;background:#070b12;border:1px solid #e6b34d;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.55);color:#E8EDF7;font-family:Arial,sans-serif;overflow:hidden';

    const header = document.createElement('div');
    header.className = 'qc-panel-header';
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:#0d1424;border-bottom:1px solid #263044;cursor:move;user-select:none;font-size:12px;font-weight:bold;color:#e6b34d';
    const title = document.createElement('span');
    title.textContent = 'Quality Control Report';
    const right = document.createElement('div');
    right.style.cssText = 'display:flex;gap:5px;align-items:center';
    const count = document.createElement('span');
    count.className = 'qc-countdown';
    count.style.cssText = 'font-weight:normal;color:#8a93a6;font-size:11px';
    const min = button('—', () => {
      minimized = !minimized;
      panel.style.height = minimized ? 'auto' : 'min(720px,calc(100vh - 24px))';
      body.style.display = minimized ? 'none' : 'flex';
      min.textContent = minimized ? '+' : '—';
    });
    min.title = 'Minimize';
    const hide = button('×', () => hidePanel());
    hide.title = 'Hide';
    hide.setAttribute('aria-label', 'Hide QC report');
    right.append(count, min, hide);
    header.append(title, right);

    const body = document.createElement('div');
    body.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
    const toolbar = document.createElement('div');
    toolbar.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;padding:7px;border-bottom:1px solid #263044';

    const autoShow = button('', () => {
      settings.autoShow = !settings.autoShow;
      saveSettings();
      syncToolbar();
    });
    autoShow.className = 'qc-auto-show';
    const autoSave = button('', () => {
      settings.autoSave = !settings.autoSave;
      saveSettings();
      syncToolbar();
    });
    autoSave.className = 'qc-auto-save';

    toolbar.append(
      button('Refresh Now', () => refresh()),
      button('Pop-out HTML', () => popout()),
      button('Save HTML', () => saveReport()),
      button('Reset QC', () => resetQC()),
      autoShow,
      autoSave
    );
    const notice = document.createElement('div');
    notice.className = 'qc-notice';
    notice.style.cssText = 'padding:0 8px;color:#8a93a6;font-size:10px;overflow-wrap:anywhere';
    const frame = document.createElement('iframe');
    frame.title = 'Quality Control Snapshot';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.style.cssText = 'border:0;width:100%;flex:1;min-height:0;background:#070b12';
    body.append(toolbar, notice, frame);
    panel.append(header, body);
    document.body.appendChild(panel);

    let start = null;
    header.addEventListener('mousedown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const r = panel.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      e.preventDefault();
      frame.style.pointerEvents = 'none';
    });
    document.addEventListener('mousemove', e => {
      if (!start) return;
      dragged = true;
      const left = Math.max(0, Math.min(window.innerWidth - 60, start.left + e.clientX - start.x));
      const top = Math.max(0, Math.min(window.innerHeight - 40, start.top + e.clientY - start.y));
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
    });
    document.addEventListener('mouseup', () => {
      start = null;
      frame.style.pointerEvents = '';
    });
    syncToolbar();
    return panel;
  }

  function syncToolbar() {
    const panel = document.getElementById('ether-qc-panel');
    if (!panel) return;
    panel.querySelector('.qc-auto-show').textContent = 'Auto-show (2m): ' + (settings.autoShow ? 'ON' : 'OFF');
    panel.querySelector('.qc-auto-save').textContent = 'Auto-save HTML: ' + (settings.autoSave ? 'ON' : 'OFF');
    panel.querySelector('.qc-countdown').textContent = 'Next: ' + countdown();
  }

  function refresh() {
    const snapshot = buildSnapshot();
    const panel = document.getElementById('ether-qc-panel');
    if (panel && panel.style.display !== 'none') {
      const frame = panel.querySelector('iframe');
      frame.srcdoc = buildQCHtmlDocument(snapshot);
      syncToolbar();
    }
    updateCard(snapshot);
    return snapshot;
  }

  function showPanel() {
    const panel = createPanel();
    if (!panel) return;
    dismissed = false;
    panel.style.display = 'flex';
    positionPanel(panel);
    refresh();
  }
  function hidePanel() {
    const panel = document.getElementById('ether-qc-panel');
    if (panel) panel.style.display = 'none';
    dismissed = true;
  }
  function togglePanel() {
    const panel = document.getElementById('ether-qc-panel');
    if (panel && panel.style.display !== 'none') hidePanel();
    else showPanel();
  }

  function popout() {
    const html = buildQCHtmlDocument(buildSnapshot());
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const tab = window.open(url, '_blank');
    if (!tab) setNotice('Pop-out was blocked by the browser. Use Save HTML instead.');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function resetQC() {
    collectDom();
    const d = load();
    for (const t of d.trades) t.excluded = true;
    d.resetAt = Date.now();
    d.zoneBaseline = {};
    for (const [key, s] of Object.entries(locationStats())) {
      d.zoneBaseline[key] = {
        wins: Number(s.dayWins != null ? s.dayWins : s.wins) || 0,
        losses: Number(s.dayLosses != null ? s.dayLosses : s.losses) || 0
      };
    }
    persist();
    const status = document.getElementById('ether-status');
    if (status && /^(Pre-click check: )?QC/.test(status.textContent || '')) status.textContent = 'QC reset';
    return refresh();
  }

  function updateCard(snapshot) {
    const pill = document.getElementById('ether-qc-status');
    if (!pill) return;
    try {
      const s = snapshot || compute(currentPair(), currentZone());
      const v = s.decision.verdict;
      const text = 'QC: ' + v + (v === 'ALLOW' && s.wins + s.losses > 0 ? ' · ' + Math.round(s.winRate) + '%' : '');
      if (pill.textContent !== text) pill.textContent = text;
      pill.style.color = v === 'HOLD' ? '#ef4d4d' : v === 'CAUTION' ? '#e6b34d' : '#2fbf71';
      pill.style.borderColor = pill.style.color;
      pill.title = s.decision.reason;
    } catch (e) {}
  }

  function tick() {
    try { collectDom(); } catch (e) { console.warn('Ether QC collection:', e); }
    updateCard();
    syncToolbar();
  }

  function autoSnapshot() {
    nextAt = Date.now() + INTERVAL;
    const panel = document.getElementById('ether-qc-panel');
    if (settings.autoShow && !dismissed) {
      if (!panel || panel.style.display === 'none') showPanel();
      else refresh();
    } else refresh();
    if (settings.autoSave) saveReport();
  }

  window.EtherQC = {
    recordTradeOutcome,
    collectDom,
    evaluatePreTradeQC,
    buildSnapshot,
    buildQCHtmlDocument,
    resetQC,
    refresh,
    showPanel,
    hidePanel,
    togglePanel,
    saveReport,
    tick,
    getSettings: () => Object.assign({}, settings)
  };

  setInterval(autoSnapshot, INTERVAL);
  setInterval(syncToolbar, 1000);
})();
