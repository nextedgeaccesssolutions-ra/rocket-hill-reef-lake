// Ether: adaptive cooldown, per-pair virtual stop-loss, and pre-click confirmation.
const ETHER_PAIR_COOLING_MS = 15 * 60 * 1000;

function etherPairKey(pair) {
  return normalizeEtherPair(pair) || 'UNKNOWN';
}

function loadEtherPairData() {
  try {
    const data = JSON.parse(localStorage.getItem('ether_pair_stats') || 'null');
    if (data && typeof data === 'object') return data;
  } catch (e) {}
  return {};
}

let etherPairDataLoaded = false;
let etherPendingTrades = [];
let etherRecentSettlements = [];

function ensureEtherPairData() {
  if (etherPairDataLoaded) return;
  etherPairDataLoaded = true;
  const data = loadEtherPairData();
  state.pairStats = data.pairs && typeof data.pairs === 'object' && !Array.isArray(data.pairs)
    ? data.pairs : (state.pairStats && typeof state.pairStats === 'object' ? state.pairStats : {});
  etherPendingTrades = Array.isArray(data.pending) ? data.pending : [];
}

function saveEtherPairData() {
  try {
    localStorage.setItem('ether_pair_stats', JSON.stringify({ pairs: state.pairStats, pending: etherPendingTrades }));
  } catch (e) {}
}

function getAdaptiveCooldown(ticks = state.ticks) {
  const prices = (Array.isArray(ticks) ? ticks : []).slice(-20)
    .map(t => Number(t && (t.price ?? t.close)))
    .filter(p => Number.isFinite(p) && p > 0);
  if (prices.length < 3) return { ms: 5000, volatility: 0, averageRange: 0, level: 'normal' };

  const changes = [];
  for (let i = 1; i < prices.length; i++) changes.push((prices[i] - prices[i - 1]) / prices[i - 1] * 100);
  const mean = changes.reduce((a, b) => a + b, 0) / changes.length;
  const sd = Math.sqrt(changes.reduce((a, b) => a + (b - mean) ** 2, 0) / changes.length);
  const averageRange = changes.reduce((a, b) => a + Math.abs(b), 0) / changes.length;
  const recent = changes.slice(-3);
  const recentAverage = recent.reduce((a, b) => a + Math.abs(b), 0) / recent.length;
  const baseline = changes.slice(0, -3);
  const baselineAverage = baseline.length ? baseline.reduce((a, b) => a + Math.abs(b), 0) / baseline.length : 0;

  // Percent movement per sampled tick. Small, steady movements keep the 5-second minimum.
  const volatility = Math.max(sd, averageRange);
  let ms = 5000;
  if (volatility > 0.005) ms += Math.min(1, (volatility - 0.005) / 0.045) * 25000;
  const spike = baselineAverage > 0 && recentAverage > 0.002 && recentAverage > baselineAverage * 3;
  if (spike) ms = Math.max(ms, Math.min(30000, 10000 + (recentAverage / baselineAverage - 3) * 4000));
  ms = Math.round(Math.max(5000, Math.min(30000, ms)) / 1000) * 1000;
  return { ms, volatility, averageRange, level: spike ? 'spiky' : ms >= 15000 ? 'high' : ms > 5000 ? 'elevated' : 'normal' };
}

function getEtherPairStats(pair) {
  ensureEtherPairData();
  const key = etherPairKey(pair);
  if (!Object.prototype.hasOwnProperty.call(state.pairStats, key) || !state.pairStats[key]) {
    Object.defineProperty(state.pairStats, key, {
      value: { pair: pair || 'UNKNOWN', wins: 0, losses: 0, consecutiveLosses: 0, netLosses: 0, coolingDownUntil: 0, status: 'active' },
      writable: true, enumerable: true, configurable: true
    });
  }
  const stats = state.pairStats[key];
  if (stats.status === 'cooling down' && Date.now() >= stats.coolingDownUntil) {
    stats.status = 'active';
    stats.coolingDownUntil = 0;
    stats.consecutiveLosses = 0;
    stats.netLosses = 0;
    saveEtherPairData();
  }
  return stats;
}

function isEtherPairCooling(pair) {
  const stats = getEtherPairStats(pair);
  return stats.status === 'cooling down' && Date.now() < stats.coolingDownUntil;
}

function recordEtherPairResult(pair, result) {
  const stats = getEtherPairStats(pair);
  if (result === 'win') {
    stats.wins++;
    stats.consecutiveLosses = 0;
    stats.netLosses = Math.max(0, stats.netLosses - 1);
  } else if (result === 'loss') {
    stats.losses++;
    stats.consecutiveLosses++;
    stats.netLosses++;
    if (stats.consecutiveLosses >= 2 || stats.netLosses >= 2) {
      if (stats.status !== 'cooling down') stats.coolingDownUntil = Date.now() + ETHER_PAIR_COOLING_MS;
      stats.status = 'cooling down';
    }
  }
  saveEtherPairData();
  updateEtherFeatureDisplay();
  return stats;
}

function feedEtherQCTrade(trade, result) {
  try {
    if (typeof window !== 'undefined' && window.EtherQC && typeof window.EtherQC.recordTradeOutcome === 'function') {
      window.EtherQC.recordTradeOutcome({
        id: trade.id,
        pair: trade.pair,
        action: trade.action,
        stake: trade.stake,
        payout: trade.payout,
        location: trade.location,
        outcome: result,
        time: Date.now()
      });
    }
  } catch (e) { console.warn('Ether QC recording:', e); }
}

function trackEtherTrade(trade) {
  ensureEtherPairData();
  etherPendingTrades.push({
    id: trade.id,
    pair: trade.pair,
    action: trade.action,
    price: trade.price,
    expiresAt: Date.now() + trade.duration * 1000,
    location: trade.location || (typeof getEtherTradingLocation === 'function' ? getEtherTradingLocation() : null),
    stake: trade.stake != null ? trade.stake : null,
    payout: trade.payout != null ? trade.payout : null
  });
  saveEtherPairData();
  setTimeout(settleEtherTrades, trade.duration * 1000 + 50);
}

function settleEtherTrades() {
  ensureEtherPairData();
  const now = Date.now();
  let changed = false;
  for (const trade of [...etherPendingTrades]) {
    if (now < trade.expiresAt) continue;
    const key = etherPairKey(trade.pair);
    let exitPrice = null;
    if (now - trade.expiresAt <= 10000) {
      const quote = etherQuotes.get(key);
      if (quote && quote.t >= trade.expiresAt - 1000 && now - quote.t <= 5000) exitPrice = quote.price;
      else if (etherPairKey(readPair()) === key) exitPrice = readPrice();
    }
    if (!exitPrice && now - trade.expiresAt <= 10000) continue;

    etherPendingTrades = etherPendingTrades.filter(t => t.id !== trade.id);
    changed = true;
    if (exitPrice) {
      const result = exitPrice === trade.price ? 'tie'
        : ((trade.action === 'BUY' && exitPrice > trade.price) || (trade.action === 'SELL' && exitPrice < trade.price)) ? 'win' : 'loss';
      recordEtherPairResult(trade.pair, result, trade.location || undefined);
      feedEtherQCTrade(trade, result);
      etherRecentSettlements.push({ id: trade.id, pair: trade.pair, time: now });
      const saved = state.trades.find(t => t.id === trade.id);
      if (saved) {
        saved.virtualResult = result;
        saved.exitPrice = exitPrice;
      }
    }
  }
  etherRecentSettlements = etherRecentSettlements.filter(t => now - t.time <= 15000);
  if (changed) {
    saveEtherPairData();
    save();
  }
}

function handleEtherReportedResult(msg) {
  ensureEtherPairData();
  const pairKey = msg.pair ? etherPairKey(msg.pair) : null;
  let index = -1;
  if (msg.id) index = etherPendingTrades.findIndex(t => t.id === msg.id);
  else index = etherPendingTrades.findIndex(t => !pairKey || etherPairKey(t.pair) === pairKey);

  if (index >= 0) {
    const [trade] = etherPendingTrades.splice(index, 1);
    recordEtherPairResult(trade.pair, msg.win ? 'win' : 'loss', trade.location || undefined);
    feedEtherQCTrade(trade, msg.win ? 'win' : 'loss');
    return;
  }

  // An external result may arrive after the virtual expiry check already counted this trade.
  const recentIndex = etherRecentSettlements.findIndex(t =>
    Date.now() - t.time <= 15000 && (msg.id ? t.id === msg.id : (!pairKey || etherPairKey(t.pair) === pairKey)));
  if (recentIndex >= 0) {
    etherRecentSettlements.splice(recentIndex, 1);
    return;
  }
  if (msg.id) return;
  recordEtherPairResult(msg.pair || state.pair, msg.win ? 'win' : 'loss');
  feedEtherQCTrade({ pair: msg.pair || state.pair, action: msg.action || msg.direction, stake: msg.amount != null ? msg.amount : null, payout: state.payout }, msg.win ? 'win' : 'loss');
}

const ETHER_MAX_SCALP_AMOUNT = 5000;
if (typeof window !== 'undefined') window.ETHER_MAX_SCALP_AMOUNT = ETHER_MAX_SCALP_AMOUNT;

function parseEtherBrokerExpiry(text) {
  let t = String(text == null ? '' : text).trim().toUpperCase();
  if (!t) return null;
  t = t.replace(/^(?:EXPIRATION(?:\s+TIME)?|EXPIRY|TIME)\s*:?\s*/, '').trim();
  let value = null;
  let m;
  if ((m = t.match(/^(\d{1,2}):(\d{2}):(\d{2})$/))) {
    if (Number(m[2]) < 60 && Number(m[3]) < 60) value = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  } else if ((m = t.match(/^(\d{1,3}):(\d{2})$/))) {
    if (Number(m[2]) < 60) value = Number(m[1]) * 60 + Number(m[2]);
  } else if ((m = t.match(/^S\s*(\d+)$/))) value = Number(m[1]);
  else if ((m = t.match(/^M\s*(\d+)$/))) value = Number(m[1]) * 60;
  else if ((m = t.match(/^H\s*(\d+)$/))) value = Number(m[1]) * 3600;
  else if ((m = t.match(/^(\d+)\s*(S|SEC|SECS|SECONDS?)$/))) value = Number(m[1]);
  else if ((m = t.match(/^(\d+)\s*(M|MIN|MINS|MINUTES?)$/))) value = Number(m[1]) * 60;
  else if ((m = t.match(/^(\d+)\s*(H|HR|HRS|HOURS?)$/))) value = Number(m[1]) * 3600;
  else if ((m = t.match(/^(\d+)\s*(?:M|MIN|MINS|MINUTES?)\s*(\d+)\s*(?:S|SEC|SECS|SECONDS?)$/))) {
    value = Number(m[1]) * 60 + Number(m[2]);
  }
  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

function formatEtherExpiryClock(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function etherTimerVisible(el) {
  if (!el || !el.isConnected || el.closest('#ether-card')) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && !el.disabled;
}

function etherTimerElementValue(el) {
  if (el.tagName === 'INPUT') {
    const parsed = parseEtherBrokerExpiry(el.value);
    if (parsed !== null) return parsed;
    if (/^\d+$/.test(String(el.value).trim()) && Number(el.value) > 0) return Number(el.value);
    return null;
  }
  return parseEtherBrokerExpiry(el.textContent);
}

function readEtherBrokerExpiryElement() {
  const selectors = [
    '.block--expiration-inputs .value__val',
    '[data-qa="expiration-time"]',
    '[data-test="expiration"]',
    '.block--expiration-inputs .control__value--time',
    '.control__value--time',
    '.block--expiration-inputs input',
    '[data-qa="expiration-time"] input',
    '[data-test="expiration"] input'
  ];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (!etherTimerVisible(el)) continue;
      const value = etherTimerElementValue(el);
      if (value !== null) return { element: el, value };
    }
  }
  return null;
}

function readEtherBrokerExpiry() {
  const found = readEtherBrokerExpiryElement();
  return found ? found.value : null;
}

function isEtherSupportedDuration(value) {
  const d = Number(value);
  if (!Number.isInteger(d) || d <= 0) return false;
  const select = document.getElementById('ether-dur');
  if (select && [...select.options].some(o => Number(o.value) === d)) return true;
  return d <= 300;
}

function ensureEtherDurationOption(select, value) {
  if (!select) return false;
  const d = Number(value);
  if ([...select.options].some(o => Number(o.value) === d)) return true;
  if (!isEtherSupportedDuration(d)) return false;
  const option = document.createElement('option');
  option.value = String(d);
  option.textContent = d >= 60 && d % 60 === 0 ? (d / 60) + 'min' : d + 's';
  const before = [...select.options].find(o => Number(o.value) > d);
  select.insertBefore(option, before || null);
  return true;
}

let etherLastBrokerExpiry = null;
let etherTimerPush = null;
let etherTimerGeneration = 0;
let etherTimerObserver = null;
let etherTimerObserverPending = false;

function etherTimerScopes() {
  const selectors = [
    '.block--expiration-inputs',
    '[data-qa="expiration-time"]',
    '[data-test="expiration"]',
    '[class*="expiration"]',
    '[class*="Expiration"]',
    '[class*="time-picker"]',
    '[class*="timepicker"]',
    '.dops__timeframes',
    '.dops'
  ];
  const scopes = [];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (el.closest('#ether-card') || el.closest('.block--bet-amount') || scopes.includes(el)) continue;
      if (selector === '.dops') {
        const text = (el.textContent || '').trim();
        if (!/(?:^|\s)(?:S\d+|M\d+|\d{1,2}:\d{2}:\d{2})(?:\s|$)/i.test(text) && !/expiration|time/i.test(text)) continue;
      }
      scopes.push(el);
    }
  }
  return scopes;
}

function etherTimerCandidates(selector) {
  const result = [];
  for (const scope of etherTimerScopes()) {
    const list = [...(scope.matches(selector) ? [scope] : []), ...scope.querySelectorAll(selector)];
    for (const el of list) {
      if (!result.includes(el) && etherTimerVisible(el) && !el.closest('.block--bet-amount, .btn-call, .btn-put')) result.push(el);
    }
  }
  return result;
}

function findEtherExpiryInput() {
  const inputs = etherTimerCandidates('.block--expiration-inputs input, [data-qa="expiration-time"] input, [data-test="expiration"] input, [class*="expiration"] input');
  const usable = inputs.filter(el => !el.readOnly && !['hidden', 'checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type));
  return usable[0] || null;
}

function writeEtherExpiryInput(input, seconds) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const numeric = input.type === 'number' || /^\d+$/.test(String(input.value).trim());
  setter.call(input, numeric ? String(seconds) : formatEtherExpiryClock(seconds));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function etherTimerSafeClick(el) {
  if (!etherTimerVisible(el)) return false;
  const action = el.closest('.btn-call, .btn-put, [data-qa="call-button"], [data-qa="put-button"], .block--bet-amount, #ether-card');
  if (action || /^(buy|sell|higher|lower|call|put)$/i.test((el.textContent || '').trim())) return false;
  el.click();
  return true;
}

function findEtherExpiryPreset(seconds) {
  const candidates = etherTimerCandidates('button, [role="button"], [role="option"], li, a, div, span');
  const matches = candidates.filter(el => {
    if (el.matches('.block--expiration-inputs, .block--expiration-inputs .value__val, .block--expiration-inputs .control, [data-qa="expiration-time"], [data-test="expiration"], .control__value--time')) return false;
    return parseEtherBrokerExpiry(el.textContent) === seconds;
  });
  // Prefer the innermost matching element.
  return matches.find(el => !matches.some(other => other !== el && el.contains(other))) || null;
}

function findEtherExpiryStepper(direction) {
  const candidates = etherTimerCandidates('button, [role="button"], [class*="plus"], [class*="minus"], [class*="increase"], [class*="decrease"], [class*="increment"], [class*="decrement"]');
  return candidates.find(el => {
    const text = (el.textContent || '').trim();
    const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '') + ' ' + String(el.className || '')).toLowerCase();
    if (direction > 0) return text === '+' || /increase|increment|\bplus\b|[-_]plus|plus[-_]/.test(label);
    return text === '-' || text === '−' || /decrease|decrement|\bminus\b|[-_]minus|minus[-_]/.test(label);
  }) || null;
}

function etherTimerDelay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function pushEtherTimerToBroker(seconds) {
  const promise = performEtherTimerPush(seconds);
  if (etherTimerPush && !etherTimerPush.promise) etherTimerPush.promise = promise;
  return promise;
}

async function performEtherTimerPush(seconds) {
  seconds = Number(seconds);
  if (!isEtherSupportedDuration(seconds)) return false;
  const generation = ++etherTimerGeneration;
  const token = { generation, seconds };
  etherTimerPush = token;
  const active = () => etherTimerGeneration === generation;
  let success = false;
  try {
    if (readEtherBrokerExpiry() === seconds) {
      success = true;
      return true;
    }

    let input = findEtherExpiryInput();
    if (input) {
      writeEtherExpiryInput(input, seconds);
      await etherTimerDelay(80);
      if (!active()) return false;
      if (readEtherBrokerExpiry() === seconds) {
        success = true;
        return true;
      }
    }

    let preset = findEtherExpiryPreset(seconds);
    let opened = false;
    if (!preset) {
      const found = readEtherBrokerExpiryElement();
      let opener = found && found.element;
      if (!opener) {
        opener = [...document.querySelectorAll('.block--expiration-inputs .control, .block--expiration-inputs .value__val, .block--expiration-inputs')]
          .find(etherTimerVisible) || null;
      }
      if (opener && opener.tagName === 'INPUT') {
        opener = opener.closest('.block--expiration-inputs')?.querySelector('.control, .value__val') || null;
      }
      if (opener) {
        opened = etherTimerSafeClick(opener);
        await etherTimerDelay(100);
        if (!active()) return false;
      }
    }

    input = findEtherExpiryInput();
    if (opened && input) {
      writeEtherExpiryInput(input, seconds);
      await etherTimerDelay(80);
      if (!active()) return false;
      if (readEtherBrokerExpiry() === seconds) {
        success = true;
        return true;
      }
    }

    preset = findEtherExpiryPreset(seconds);
    if (preset) {
      etherTimerSafeClick(preset);
      await etherTimerDelay(100);
      if (!active()) return false;
      if (readEtherBrokerExpiry() === seconds) {
        success = true;
        return true;
      }
    }

    for (let i = 0; i < 20 && active(); i++) {
      const current = readEtherBrokerExpiry();
      if (current === seconds) break;
      if (current === null) break;
      const stepper = findEtherExpiryStepper(seconds > current ? 1 : -1);
      if (!stepper || !etherTimerSafeClick(stepper)) break;
      await etherTimerDelay(60);
      if (!active()) return false;
      const next = readEtherBrokerExpiry();
      if (next === null || next === current) break;
      if ((seconds > current && next > seconds) || (seconds < current && next < seconds)) break;
    }
    success = readEtherBrokerExpiry() === seconds;
    return success;
  } catch (e) {
    console.warn('Ether timer sync:', e);
    return false;
  } finally {
    if (active()) {
      const broker = readEtherBrokerExpiry();
      // Treat the result of our own write as observed, so a failed write does not overwrite Ether.
      if (broker !== null) etherLastBrokerExpiry = broker;
      etherTimerPush = null;
      renderEtherTimerSync(broker);
    }
  }
}

// ---- Ether 3.5.9: automatic timer correction ----
let etherTimerAutoLastAttempt = null;
let etherTimerInitialSyncPending = true;
let etherTimerAutoMemory = true;

function isEtherTimerAutoSync() {
  try {
    const value = localStorage.getItem('ether_timer_autosync');
    if (value === null) return true;
    return !['false', 'off', 'OFF', '0'].includes(value);
  } catch (e) {
    return etherTimerAutoMemory;
  }
}

function autoSyncEtherTimer() {
  if (!isEtherTimerAutoSync()) return Promise.resolve(false);
  if (etherTimerPush) {
    return etherTimerPush.promise || Promise.resolve(false);
  }
  const broker = readEtherBrokerExpiry();
  const duration = Number(state.duration);
  if (broker === null) return Promise.resolve(false);
  if (broker === duration) {
    etherTimerInitialSyncPending = false;
    return Promise.resolve(true);
  }
  if (!isEtherSupportedDuration(duration)) return Promise.resolve(false);
  const now = Date.now();
  if (etherTimerAutoLastAttempt !== null && now >= etherTimerAutoLastAttempt &&
      now - etherTimerAutoLastAttempt < 10000) return Promise.resolve(false);
  etherTimerAutoLastAttempt = now;
  return Promise.resolve(pushEtherTimerToBroker(duration)).then(ok => {
    if (ok) etherTimerInitialSyncPending = false;
    renderEtherTimerSync();
    return ok;
  }).catch(e => {
    console.warn('Ether automatic timer sync:', e);
    return false;
  });
}

function renderEtherTimerAutoSync() {
  const row = document.getElementById('ether-timer-row');
  if (!row) return;
  let toggle = document.getElementById('ether-timer-autosync');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'ether-timer-autosync';
    toggle.style.cssText = 'padding:2px 6px;border:1px solid #263044;border-radius:5px;background:#0d1424;font-size:10px;cursor:pointer;white-space:nowrap';
    row.style.flexWrap = 'wrap';
    row.appendChild(toggle);
    toggle.onclick = () => {
      const next = !isEtherTimerAutoSync();
      etherTimerAutoMemory = next;
      try { localStorage.setItem('ether_timer_autosync', next ? 'true' : 'false'); } catch (e) {}
      renderEtherTimerAutoSync();
      if (next) {
        updateEtherTimerSync();
        autoSyncEtherTimer();
      }
    };
  }
  const enabled = isEtherTimerAutoSync();
  const label = 'Auto-Sync Timer: ' + (enabled ? 'ON' : 'OFF');
  if (toggle.textContent !== label) toggle.textContent = label;
  toggle.style.color = enabled ? '#2fbf71' : '#8a93a6';
  toggle.setAttribute('aria-pressed', enabled ? 'true' : 'false');
}
// ---- end automatic timer correction ----

function renderEtherTimerSync(broker = readEtherBrokerExpiry()) {
  const text = document.getElementById('ether-timer-status');
  const button = document.getElementById('ether-timer-sync');
  if (!text || !button) return;
  const duration = Number(state.duration);
  let message;
  let color;
  if (broker === null) {
    message = 'PO Timer: waiting...';
    color = '#8a93a6';
  } else if (broker === duration) {
    message = 'PO Timer: ' + broker + 's (Synced)';
    color = '#2fbf71';
  } else {
    message = 'PO Timer: ' + broker + 's ≠ ' + duration + 's';
    color = '#f0a04b';
  }
  if (text.textContent !== message) text.textContent = message;
  text.style.color = color;
  const show = broker !== null && broker !== duration;
  button.style.display = show ? 'inline-block' : 'none';
  renderEtherTimerAutoSync();
}

function updateEtherTimerSync() {
  const select = document.getElementById('ether-dur');
  if (!select) return;
  const broker = readEtherBrokerExpiry();
  if (broker !== null && !etherTimerPush) {
    if (etherLastBrokerExpiry === null) {
      // Preserve Ether's saved duration on first load; show any mismatch with a Sync button.
      etherLastBrokerExpiry = broker;
    } else if (broker !== etherLastBrokerExpiry) {
      etherLastBrokerExpiry = broker;
      // A later change made in Pocket Option is still adopted by Ether.
      etherTimerInitialSyncPending = false;
      if (ensureEtherDurationOption(select, broker)) {
        if (Number(state.duration) !== broker) {
          state.duration = broker;
          save();
        }
        select.value = String(broker);
        if (typeof updateEtherStake === 'function') updateEtherStake();
      }
    }
  }
  renderEtherTimerSync(broker);
}

function initEtherTimerSync() {
  const select = document.getElementById('ether-dur');
  if (!select) return;
  ensureEtherDurationOption(select, state.duration);
  select.value = String(state.duration);

  let lastEvent = null;
  const onChange = e => {
    const d = Number(e.target.value);
    if (!isEtherSupportedDuration(d)) return;
    const changed = Number(state.duration) !== d;
    state.duration = d;
    save();
    updateEtherStake();
    // A select can emit both input and change for one user action.
    const duplicate = !changed && lastEvent && lastEvent.d === d && Date.now() - lastEvent.time < 500;
    if (!duplicate) {
      lastEvent = { d, time: Date.now() };
      pushEtherTimerToBroker(d);
    }
    renderEtherTimerSync();
  };
  select.oninput = onChange;
  select.onchange = onChange;
  document.getElementById('ether-timer-sync').onclick = () => { pushEtherTimerToBroker(Number(state.duration)); };

  for (const type of ['input', 'change', 'click']) {
    document.addEventListener(type, e => {
      if (e.target && e.target.closest && e.target.closest('#ether-card')) return;
      setTimeout(updateEtherTimerSync, 0);
    });
  }

  if (typeof MutationObserver === 'function' && !etherTimerObserver) {
    etherTimerObserver = new MutationObserver(records => {
      const relevant = records.some(r => {
        const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        return el && !el.closest('#ether-card');
      });
      if (!relevant || etherTimerObserverPending) return;
      etherTimerObserverPending = true;
      setTimeout(() => {
        etherTimerObserverPending = false;
        updateEtherTimerSync();
      }, 50);
    });
    etherTimerObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'class', 'style'] });
  }
  updateEtherTimerSync();
  if (etherTimerInitialSyncPending) autoSyncEtherTimer();
}

function checkEtherMaxScalpAmount() {
  if (typeof parseEtherMoney !== 'function') return { ok: true };
  const values = [];
  if (typeof getEtherBrokerAmountInput === 'function') {
    const broker = getEtherBrokerAmountInput();
    if (broker) values.push(parseEtherMoney(broker.value));
  }
  const amount = document.getElementById('ether-amount');
  if (amount) values.push(parseEtherMoney(amount.value));
  if (typeof state !== 'undefined' && state.amount != null) values.push(parseEtherMoney(state.amount));
  if (values.some(v => v !== null && v > ETHER_MAX_SCALP_AMOUNT)) {
    return { ok: false, reason: 'Max scalp amount is $5,000 — capped for auto-trade.' };
  }
  return { ok: true };
}

function confirmEtherTrade(signal, trade) {
  const fail = reason => ({ ok: false, reason: 'Pre-click check: ' + reason });
  if (!signal || !trade || (signal.action !== 'BUY' && signal.action !== 'SELL')) return fail('invalid signal');
  if (!state.auto || state.paused) return fail('auto trading is off or paused');
  if (!Number.isFinite(trade.time) || Date.now() - trade.time > 3000 || Date.now() < trade.time) return fail('signal is stale');

  const livePair = readPair();
  if (etherPairKey(livePair) !== etherPairKey(trade.pair)) return fail('trading pair changed');
  if (isEtherPairCooling(livePair)) return fail('Cooling down (' + livePair + ')');

  const session = checkLocationLock();
  if (!session.allowed) return fail(session.message);
  const country = checkCountryProfileLock();
  if (!country.ok) return fail(country.reason);

  const cap = checkEtherMaxScalpAmount();
  if (!cap.ok) return fail(cap.reason);

  if (typeof window !== 'undefined' && window.EtherQC && typeof window.EtherQC.evaluatePreTradeQC === 'function') {
    const qc = window.EtherQC.evaluatePreTradeQC(trade.pair, typeof getEtherTradingLocation === 'function' ? getEtherTradingLocation() : trade.location);
    if (!qc.allowed) return fail(qc.reason);
  }

  if (typeof updateEtherTimerSync === 'function') updateEtherTimerSync();
  const durationEl = document.getElementById('ether-dur');
  const duration = Number(state.duration);
  if (!isEtherSupportedDuration(duration) || duration !== Number(trade.duration) ||
      !durationEl || Number(durationEl.value) !== duration ||
      ![...durationEl.options].some(o => Number(o.value) === duration)) return fail('selected expiry does not match');

  const brokerDuration = readEtherBrokerExpiry();
  if (etherTimerPush) return fail('Pocket Option timer is still synchronizing');
  if (brokerDuration !== null && brokerDuration !== duration) {
    return fail('Pocket Option expiry is ' + brokerDuration + 's, Ether is set to ' + duration + 's');
  }

  const payout = readPayout();
  if (!Number.isFinite(payout) || payout < Math.max(90, PAYOUT_STOP_CONFIG.minPayout)) {
    return fail(payout ? 'payout ' + payout + '% is below the minimum' : 'payout not readable');
  }

  const price = readPrice();
  if (!price || !Number.isFinite(price)) return fail('price not readable');
  const lastTick = state.ticks[state.ticks.length - 1];
  if (!lastTick || Date.now() - lastTick.t > 3000) return fail('price data is stale');

  if ((signal.action === 'BUY' && (price < trade.price || price < lastTick.price)) ||
      (signal.action === 'SELL' && (price > trade.price || price > lastTick.price))) {
    return fail('price moved against ' + signal.action);
  }

  const ticks = price === lastTick.price ? state.ticks : state.ticks.concat([{ price, t: Date.now() }]);
  const latest = signalEngine(ticks, payout, duration);
  if (!latest || latest.action !== signal.action) return fail('signal is no longer ' + signal.action);

  return { ok: true, price, payout, duration };
}

function updateEtherFeatureDisplay() {
  const card = document.getElementById('ether-card');
  if (!card) return;
  let el = document.getElementById('ether-features');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ether-features';
    el.style.cssText = 'font-size:11px;color:#8a93a6;margin-top:8px;white-space:pre-line';
    card.appendChild(el);
  }
  const cooldown = getAdaptiveCooldown(state.ticks);
  const lines = ['Cooldown: ' + (cooldown.ms / 1000) + 's (' + cooldown.level + ' volatility)'];
  if (state.pair && isEtherPairCooling(state.pair)) {
    const remaining = Math.ceil((getEtherPairStats(state.pair).coolingDownUntil - Date.now()) / 60000);
    lines.push('Cooling down (' + state.pair + ') - ' + remaining + ' min');
  }
  const text = lines.join('\n');
  if (el.textContent !== text) el.textContent = text;
}

const etherFeatureRequests = new Map();
window.addEventListener('message', e => {
  if (e.source !== window || e.origin !== window.location.origin) return;
  const msg = e.data;
  if (!msg || msg.type !== 'ether-feature-result') return;
  const pending = etherFeatureRequests.get(msg.id);
  if (!pending) return;
  etherFeatureRequests.delete(msg.id);
  clearTimeout(pending.timer);
  pending.resolve(msg.result || { ok: false, reason: 'No response' });
});

function sendEtherFeatureRequest(kind, payload) {
  return new Promise(resolve => {
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => {
      etherFeatureRequests.delete(id);
      resolve({ ok: false, reason: 'Extension response timed out' });
    }, 15000);
    etherFeatureRequests.set(id, { resolve, timer });
    try {
      window.postMessage({ type: 'ether-feature-request', id, kind, payload }, window.location.origin);
    } catch (e) {
      clearTimeout(timer);
      etherFeatureRequests.delete(id);
      resolve({ ok: false, reason: e.message });
    }
  });
}

function journalEtherTrade(trade) {
  sendEtherFeatureRequest('journal', trade).then(result => {
    if (!result.ok) console.warn('Ether journal:', result.reason || 'Journal entry incomplete');
  }).catch(() => {});
}
