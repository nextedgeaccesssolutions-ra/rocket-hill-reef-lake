/**
 * Ether 3.5.5 - Best-practices auto location switcher.
 * At 92% payout, breakeven win rate is about 52.1%.
 */
const ETHER_LOCATION_STOP_KEY = 'ether_location_stoploss';
const ETHER_LOCATION_STOP_LOG_KEY = 'ether_location_stoploss_journal';
const ETHER_LOCATION_LOSS_LIMIT = 3;
const ETHER_LOCATION_COOLDOWN_MS = 30 * 60 * 1000;
const ETHER_LOCATION_CORE_ZONES = ['europe', 'us', 'manila', 'asia', 'oceania'];

const ETHER_LOCATION_LABELS = {
  europe: 'Europe',
  us: 'US',
  asia: 'Tokyo',
  manila: 'Manila',
  oceania: 'Oceania'
};

function etherLocationDay(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function etherLocationLabel(key) {
  if (!key) return 'current location';
  if (Object.prototype.hasOwnProperty.call(ETHER_LOCATION_LABELS, key)) return ETHER_LOCATION_LABELS[key];
  return String(key);
}

function etherLocationEdgeBreak(stats) {
  const wins = Number(stats.wins) || 0;
  const losses = Number(stats.losses) || 0;
  const total = wins + losses;
  if ((Number(stats.consecutiveLosses) || 0) >= 3) return '3 consecutive losses';
  if (losses - wins >= 3) return 'Net -' + (losses - wins);
  if (total >= 5 && wins / total < 0.45) return 'Win rate ' + Number((wins / total * 100).toFixed(1)) + '% after ' + total + ' trades';
  return null;
}

function etherLocationMessage(key) {
  const store = loadEtherLocationStore();
  const stats = store.locations[key || 'unassigned'];
  const reason = (stats && stats.stopReason) || 'Edge break';
  return reason + ' in ' + etherLocationLabel(key) + '. Switch location?';
}

function etherProfileKeyForLocation(locationKey) {
  if (typeof COUNTRY_PROFILES === 'undefined') return null;
  // Session "asia" is Tokyo; the country profile named "asia" is Manila.
  if (typeof SESSIONS !== 'undefined' && Object.prototype.hasOwnProperty.call(SESSIONS, locationKey)) {
    const tz = SESSIONS[locationKey].timezone;
    return Object.keys(COUNTRY_PROFILES).find(k => COUNTRY_PROFILES[k].timezone === tz) || null;
  }
  if (Object.prototype.hasOwnProperty.call(COUNTRY_PROFILES, locationKey)) return locationKey;
  return null;
}

function etherSessionKeyForProfile(profile) {
  if (!profile || typeof SESSIONS === 'undefined') return null;
  return Object.keys(SESSIONS).find(k => SESSIONS[k].timezone === profile.timezone) || null;
}

function getEtherTradingLocation() {
  if (typeof getActivePocketOptionZone === 'function') {
    try {
      const zone = getActivePocketOptionZone();
      if (zone) return zone;
    } catch (e) {}
  }
  let profile = null;
  let target = null;
  try { if (typeof getProfile === 'function') profile = getProfile(); } catch (e) {}
  try { if (typeof getTargetCountry === 'function') target = getTargetCountry(); } catch (e) {}
  const source = typeof pocketOptionTzSource !== 'undefined' ? pocketOptionTzSource : null;
  if (profile && (source === 'profile' || !target)) {
    const key = etherSessionKeyForProfile(profile);
    if (key) return key;
  }
  if (target) return target;
  if (profile) return etherSessionKeyForProfile(profile);
  return null;
}

function emptyEtherLocationStore(day, enabled = true) {
  return {
    version: 2,
    day: day || etherLocationDay(),
    active: null,
    locations: {},
    autoSwitchEnabled: enabled !== false,
    autoSwitchCount: 0,
    dailyWins: 0,
    dailyLosses: 0,
    dailyHalted: false,
    dailyHaltReason: '',
    lastSwitchEvent: null,
    switchBannerDismissed: false,
    breakerSwitchBase: 0,
    breakerNetBase: 0
  };
}

let etherLocationStore = null;
let etherLocationApplyingSwitch = false;
let etherLocationWrapped = false;

function resetEtherLocationCycle(stats) {
  stats.wins = 0;
  stats.losses = 0;
  stats.consecutiveLosses = 0;
  stats.cooldownUntil = 0;
  stats.stopped = false;
  stats.stoppedAt = null;
  stats.logged = false;
  stats.stopReason = '';
}

function loadEtherLocationStore() {
  if (etherLocationStore) return etherLocationStore;
  let data = null;
  try { data = JSON.parse(localStorage.getItem(ETHER_LOCATION_STOP_KEY) || 'null'); } catch (e) { data = null; }
  if (!data || typeof data !== 'object' || typeof data.day !== 'string') data = emptyEtherLocationStore();
  if (!data.locations || typeof data.locations !== 'object' || Array.isArray(data.locations)) data.locations = {};

  if (data.version !== 2) {
    let wins = 0, losses = 0;
    for (const stats of Object.values(data.locations)) {
      if (!stats || typeof stats !== 'object') continue;
      stats.wins = Number(stats.wins) || 0;
      stats.losses = Number(stats.losses) || 0;
      stats.consecutiveLosses = Number(stats.consecutiveLosses) || (stats.wins === 0 ? stats.losses : 0);
      stats.dayWins = stats.wins;
      stats.dayLosses = stats.losses;
      wins += stats.wins;
      losses += stats.losses;
      const reason = etherLocationEdgeBreak(stats);
      if (stats.stopped && reason) {
        stats.stopReason = reason;
        stats.cooldownUntil = (Number(stats.stoppedAt) || Date.now()) + ETHER_LOCATION_COOLDOWN_MS;
      } else {
        stats.stopped = false;
        stats.stoppedAt = null;
        stats.logged = false;
        stats.cooldownUntil = 0;
        stats.stopReason = '';
      }
    }
    data.dailyWins = wins;
    data.dailyLosses = losses;
  }
  const defaults = emptyEtherLocationStore(data.day);
  for (const key of Object.keys(defaults)) {
    if (data[key] === undefined) data[key] = defaults[key];
  }
  data.version = 2;
  data.autoSwitchEnabled = data.autoSwitchEnabled !== false;
  etherLocationStore = data;
  return etherLocationStore;
}

function saveEtherLocationStore() {
  try {
    const store = loadEtherLocationStore();
    store.days = {
      [store.day]: {
        locations: store.locations,
        autoSwitchCount: store.autoSwitchCount,
        dailyWins: store.dailyWins,
        dailyLosses: store.dailyLosses,
        dailyHalted: store.dailyHalted,
        lastSwitchEvent: store.lastSwitchEvent
      }
    };
    localStorage.setItem(ETHER_LOCATION_STOP_KEY, JSON.stringify(store));
  } catch (e) {}
}

function rolloverEtherLocationDay() {
  const store = loadEtherLocationStore();
  const today = etherLocationDay();
  if (store.day !== today) {
    etherLocationStore = emptyEtherLocationStore(today, store.autoSwitchEnabled);
    etherLocationStore.active = store.active || null;
    saveEtherLocationStore();
    clearEtherLocationStatus();
    return true;
  }
  return false;
}

function getEtherLocationStats(key) {
  rolloverEtherLocationDay();
  const store = loadEtherLocationStore();
  const loc = key || 'unassigned';
  if (!store.locations[loc] || typeof store.locations[loc] !== 'object') {
    store.locations[loc] = {
      wins: 0, losses: 0, consecutiveLosses: 0, cooldownUntil: 0,
      dayWins: 0, dayLosses: 0, stopped: false, stoppedAt: null, logged: false, stopReason: ''
    };
  }
  const stats = store.locations[loc];
  stats.wins = Number(stats.wins) || 0;
  stats.losses = Number(stats.losses) || 0;
  stats.consecutiveLosses = Number(stats.consecutiveLosses) || 0;
  stats.cooldownUntil = Number(stats.cooldownUntil) || 0;
  if (stats.dayWins === undefined) stats.dayWins = stats.wins;
  if (stats.dayLosses === undefined) stats.dayLosses = stats.losses;
  stats.stopped = stats.stopped === true;
  if (stats.cooldownUntil > 0 && stats.cooldownUntil <= Date.now()) {
    resetEtherLocationCycle(stats);
    saveEtherLocationStore();
  }
  return stats;
}

function clearEtherLocationStatus() {
  if (typeof document === 'undefined') return;
  const status = document.getElementById('ether-status');
  if (status && status.dataset && status.dataset.etherLocationStatus === '1') {
    status.textContent = 'Idle';
    delete status.dataset.etherLocationStatus;
  }
}

function setEtherLocationStatus(text) {
  if (typeof document === 'undefined') return;
  const status = document.getElementById('ether-status');
  if (!status) return;
  status.textContent = text;
  status.dataset.etherLocationStatus = '1';
}

function syncEtherLocationActive() {
  rolloverEtherLocationDay();
  const store = loadEtherLocationStore();
  const current = getEtherTradingLocation();
  if (etherLocationApplyingSwitch) return current;
  if (store.active == null) {
    if (current != null) {
      store.active = current;
      saveEtherLocationStore();
    }
    return current;
  }
  if (current && store.active && current !== store.active) {
    noteEtherLocationSwitch(store.active, current);
  }
  return getEtherTradingLocation();
}

function noteEtherLocationSwitch(from, to) {
  rolloverEtherLocationDay();
  const store = loadEtherLocationStore();
  if (from && to && from !== to) {
    const prev = getEtherLocationStats(from);
    // Clear the stop on the zone being left, but retain its cooldown for automatic selection.
    const cooldown = prev.cooldownUntil;
    if (prev.stopped || cooldown > Date.now()) {
      resetEtherLocationCycle(prev);
      prev.cooldownUntil = cooldown > Date.now() ? cooldown : 0;
    } else {
      resetEtherLocationCycle(prev);
    }
  }
  if (to) {
    const next = getEtherLocationStats(to);
    if (next.stopped || next.cooldownUntil > 0 || etherLocationEdgeBreak(next)) resetEtherLocationCycle(next);
  }
  store.active = to || from || null;
  if (store.lastSwitchEvent) store.switchBannerDismissed = true;
  saveEtherLocationStore();
  clearEtherLocationStatus();
  renderEtherLocationStop();
}

function isEtherLocationStopped(key) {
  syncEtherLocationActive();
  const loc = key || getEtherTradingLocation() || 'unassigned';
  return loadEtherLocationStore().dailyHalted === true || getEtherLocationStats(loc).stopped === true;
}

function enforceEtherDailyHalt() {
  const store = loadEtherLocationStore();
  if (store.dailyHalted && typeof state !== 'undefined' && state.auto) {
    state.auto = false;
    if (typeof save === 'function') save();
    if (typeof document !== 'undefined') {
      const button = document.getElementById('ether-auto');
      if (button) {
        button.textContent = 'Auto: OFF';
        button.style.background = '#e6b34d';
      }
    }
  }
}

function checkEtherLocationStop() {
  syncEtherLocationActive();
  const store = loadEtherLocationStore();
  const loc = getEtherTradingLocation() || 'unassigned';
  const stats = getEtherLocationStats(loc);
  if (store.dailyHalted) {
    enforceEtherDailyHalt();
    return { allowed: false, daily: true, location: loc, reason: 'Daily stop', wins: stats.wins, losses: stats.losses };
  }
  if (stats.stopped) {
    return { allowed: false, location: loc, reason: 'Zone paused', wins: stats.wins, losses: stats.losses };
  }
  return { allowed: true, location: loc, wins: stats.wins, losses: stats.losses };
}

function appendEtherLocationJournalLocal(entry) {
  try {
    const list = JSON.parse(localStorage.getItem(ETHER_LOCATION_STOP_LOG_KEY) || '[]');
    const arr = Array.isArray(list) ? list : [];
    arr.push(entry);
    localStorage.setItem(ETHER_LOCATION_STOP_LOG_KEY, JSON.stringify(arr.slice(-200)));
  } catch (e) {}
}

function logEtherLocationStop(entry) {
  appendEtherLocationJournalLocal(entry);
  if (typeof sendEtherFeatureRequest === 'function') {
    try {
      sendEtherFeatureRequest('journal', entry).then(result => {
        if (!result || !result.ok) console.warn('Ether journal:', (result && result.reason) || 'Location journal incomplete');
      }).catch(() => {});
    } catch (e) {}
  }
}

function makeEtherLocationEvent(type, from, to, reason, stats) {
  const store = loadEtherLocationStore();
  const now = Date.now();
  return {
    type,
    time: now,
    timestamp: new Date(now).toISOString(),
    sessionDay: store.day,
    location: etherLocationLabel(from),
    locationKey: from,
    fromZone: from,
    toZone: to || null,
    reason,
    wins: stats.wins,
    losses: stats.losses,
    consecutiveLosses: stats.consecutiveLosses,
    autoSwitchCount: store.autoSwitchCount,
    dailyWins: store.dailyWins,
    dailyLosses: store.dailyLosses,
    cooldownUntil: stats.cooldownUntil || 0
  };
}

function isEtherLocationActiveHours(key) {
  if (typeof isInSession === 'function') return isInSession(key);
  if (typeof SESSIONS === 'undefined' || !SESSIONS[key]) return false;
  const s = SESSIONS[key];
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: s.timezone, hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const hour = parseInt(parts.find(p => p.type === 'hour').value, 10) % 24;
  return s.windowStart <= s.windowEnd ? hour >= s.windowStart && hour < s.windowEnd : hour >= s.windowStart || hour < s.windowEnd;
}

function pickEtherNextLocation(current) {
  const candidates = [];
  ETHER_LOCATION_CORE_ZONES.forEach((key, index) => {
    if (key === current) return;
    if (typeof SESSIONS !== 'undefined' && !Object.prototype.hasOwnProperty.call(SESSIONS, key)) return;
    const stats = getEtherLocationStats(key);
    if (stats.cooldownUntil > Date.now() || stats.stopped) return;
    const wins = Number(stats.dayWins) || 0;
    const losses = Number(stats.dayLosses) || 0;
    candidates.push({
      key, index,
      active: isEtherLocationActiveHours(key),
      winRate: wins + losses > 0 ? wins / (wins + losses) : 0.52,
      losses
    });
  });
  candidates.sort((a, b) =>
    Number(b.active) - Number(a.active) ||
    b.winRate - a.winRate ||
    a.losses - b.losses ||
    a.index - b.index);
  return candidates.length ? candidates[0].key : null;
}

function etherLocationShortTz(key) {
  if (typeof SESSIONS === 'undefined' || !SESSIONS[key]) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: SESSIONS[key].timezone, timeZoneName: 'shortOffset' }).formatToParts(new Date());
    const part = parts.find(p => p.type === 'timeZoneName');
    if (part) return part.value.replace(/^GMT$/, 'UTC').replace(/^GMT/, 'UTC');
  } catch (e) {}
  const offset = SESSIONS[key].offset;
  return 'UTC' + (offset >= 0 ? '+' : '') + offset;
}

function applyEtherLocation(key) {
  etherLocationApplyingSwitch = true;
  try {
    if (typeof setTargetCountry === 'function') setTargetCountry(key);
    const profileKey = etherProfileKeyForLocation(key);
    if (profileKey && typeof setCountryProfile === 'function') setCountryProfile(profileKey);
    else if (typeof clearCountryProfile === 'function') clearCountryProfile();
    if (typeof saveEtherTargetZone === 'function') {
      saveEtherTargetZone(key, key === 'asia' ? 'tokyo' : key);
    }
    if (typeof notifyPocketOptionTz === 'function') notifyPocketOptionTz('session');
  } finally {
    etherLocationApplyingSwitch = false;
  }
}

function haltEtherLocationDay(reason, loc, stats) {
  const store = loadEtherLocationStore();
  if (store.dailyHalted) return;
  store.dailyHalted = true;
  store.dailyHaltReason = reason;
  saveEtherLocationStore();
  if (typeof state !== 'undefined') {
    state.auto = false;
    if (typeof save === 'function') save();
  }
  enforceEtherDailyHalt();
  if (typeof document !== 'undefined') {
    const button = document.getElementById('ether-auto');
    if (button) {
      button.textContent = 'Auto: OFF';
      button.style.background = '#e6b34d';
    }
  }
  setEtherLocationStatus('Daily stop');
  logEtherLocationStop(makeEtherLocationEvent('location-daily-stop', loc, null, reason, stats));
}

function recordEtherLocationResult(result, locationKey) {
  if (result !== 'win' && result !== 'loss') return null;
  syncEtherLocationActive();
  const store = loadEtherLocationStore();
  const current = getEtherTradingLocation() || 'unassigned';
  const loc = locationKey || current;
  const stats = getEtherLocationStats(loc);
  const wasCooling = stats.cooldownUntil > Date.now() || stats.stopped;

  if (result === 'win') {
    stats.wins++;
    stats.dayWins++;
    stats.consecutiveLosses = 0;
    store.dailyWins++;
  } else {
    stats.losses++;
    stats.dayLosses++;
    stats.consecutiveLosses++;
    store.dailyLosses++;
  }

  const edge = result === 'loss' ? etherLocationEdgeBreak(stats) : null;
  const net = (store.dailyLosses - store.dailyWins) - (Number(store.breakerNetBase) || 0);
  let triggered = false;

  if (!store.dailyHalted && net >= 6) {
    triggered = true;
    if (!wasCooling) {
      stats.cooldownUntil = Date.now() + ETHER_LOCATION_COOLDOWN_MS;
      stats.stopReason = edge || 'Daily net -' + net;
    }
    stats.stopped = true;
    haltEtherLocationDay('daily net -' + net, loc, stats);
  } else if (edge && !wasCooling) {
    triggered = true;
    stats.cooldownUntil = Date.now() + ETHER_LOCATION_COOLDOWN_MS;
    stats.stopped = true;
    stats.stoppedAt = Date.now();
    stats.stopReason = edge;
    stats.logged = true;

    if (store.dailyHalted) {
      // The daily halt remains in force.
    } else if (loc !== current) {
      // A late result from a previous zone only puts that previous zone on cooldown.
      stats.stopped = false;
    } else {
      const next = pickEtherNextLocation(loc);
      const switches = store.autoSwitchCount - (Number(store.breakerSwitchBase) || 0);
      if (switches >= 3) {
        haltEtherLocationDay('3 auto-switches already used today', loc, stats);
      } else if (!next) {
        haltEtherLocationDay('no eligible zone available', loc, stats);
      } else if (store.autoSwitchEnabled) {
        applyEtherLocation(next);
        stats.stopped = false;
        store.active = next;
        store.autoSwitchCount++;
        const event = makeEtherLocationEvent('location-auto-switch', loc, next, edge, stats);
        event.timezone = etherLocationShortTz(next);
        store.lastSwitchEvent = event;
        store.switchBannerDismissed = false;
        if (typeof state !== 'undefined') {
          state.paused = false;
          state.streak = 0;
          if (typeof save === 'function') save();
        }
        saveEtherLocationStore();
        setEtherLocationStatus('Switched to ' + etherLocationLabel(next));
        logEtherLocationStop(event);
      } else {
        saveEtherLocationStore();
        setEtherLocationStatus('Zone paused');
        logEtherLocationStop(makeEtherLocationEvent('location-stop', loc, null, edge, stats));
      }
    }
  }

  saveEtherLocationStore();
  if (triggered && typeof syncControls === 'function') {
    try { syncControls(); } catch (e) { console.warn('Ether location controls:', e); }
  } else {
    renderEtherLocationStop();
  }
  if (typeof window !== 'undefined' && typeof window.updateEtherTimezone === 'function') window.updateEtherTimezone();
  return { location: loc, wins: stats.wins, losses: stats.losses, stopped: stats.stopped, triggered };
}

function listEtherLocationChoices() {
  return ETHER_LOCATION_CORE_ZONES.filter(k => typeof SESSIONS === 'undefined' || Object.prototype.hasOwnProperty.call(SESSIONS, k));
}

function switchEtherLocation(key, previousLocation) {
  if (!key) return false;
  if (typeof normalizeEtherZone === 'function') {
    const normalized = normalizeEtherZone(key);
    if (normalized) key = normalized;
  }
  const knownSession = typeof SESSIONS !== 'undefined' && Object.prototype.hasOwnProperty.call(SESSIONS, key);
  const knownProfile = typeof COUNTRY_PROFILES !== 'undefined' && Object.prototype.hasOwnProperty.call(COUNTRY_PROFILES, key);
  if (!knownSession && !knownProfile && !Object.prototype.hasOwnProperty.call(ETHER_LOCATION_LABELS, key)) return false;

  rolloverEtherLocationDay();
  const store = loadEtherLocationStore();
  const current = getEtherTradingLocation();
  let from = previousLocation !== undefined ? previousLocation : current;
  if (previousLocation === undefined && store.active && current === key && store.active !== key) from = store.active;

  applyEtherLocation(key);
  const to = getEtherTradingLocation() || key;
  if (from && to && from !== to) {
    noteEtherLocationSwitch(from, to);
  } else {
    store.active = to;
    if (previousLocation !== undefined && to) {
      const selected = getEtherLocationStats(to);
      if (selected.stopped || selected.cooldownUntil > 0) resetEtherLocationCycle(selected);
    }
    saveEtherLocationStore();
  }
  renderEtherLocationStop();
  if (typeof window !== 'undefined' && typeof window.updateEtherTimezone === 'function') window.updateEtherTimezone();
  return true;
}

function setEtherAutoSwitchEnabled(enabled) {
  rolloverEtherLocationDay();
  const store = loadEtherLocationStore();
  store.autoSwitchEnabled = !!enabled;
  saveEtherLocationStore();
  renderEtherLocationStop();
}

function resetEtherDailyStop(resume = true) {
  rolloverEtherLocationDay();
  const store = loadEtherLocationStore();
  if (!store.dailyHalted) return;
  store.dailyHalted = false;
  store.dailyHaltReason = '';
  store.breakerSwitchBase = store.autoSwitchCount;
  store.breakerNetBase = store.dailyLosses - store.dailyWins;
  const loc = getEtherTradingLocation() || 'unassigned';
  resetEtherLocationCycle(getEtherLocationStats(loc));
  saveEtherLocationStore();
  if (typeof state !== 'undefined') {
    state.paused = false;
    state.streak = 0;
    if (resume) state.auto = true;
    if (typeof save === 'function') save();
  }
  clearEtherLocationStatus();
  if (typeof syncControls === 'function') syncControls();
  else renderEtherLocationStop();
}

function makeEtherLocationButton(id, label, primary) {
  const button = document.createElement('button');
  button.type = 'button';
  if (id) button.id = id;
  button.textContent = label;
  button.style.cssText = primary
    ? 'flex:1;margin-top:6px;padding:5px 6px;border:none;border-radius:6px;background:#e6b34d;color:#070b12;font-weight:bold;cursor:pointer;font-size:11px'
    : 'flex:1;margin-top:6px;padding:5px 6px;border:1px solid #526078;border-radius:6px;background:#0d1424;color:#E8EDF7;cursor:pointer;font-size:11px';
  return button;
}

function toggleEtherLocationPicker(container) {
  let picker = container.querySelector('.ether-location-picker');
  if (picker) {
    picker.remove();
    return;
  }
  picker = document.createElement('div');
  picker.className = 'ether-location-picker';
  picker.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px';
  const current = getEtherTradingLocation();
  for (const choice of listEtherLocationChoices()) {
    if (choice === current) continue;
    const stats = getEtherLocationStats(choice);
    const opt = makeEtherLocationButton('', etherLocationLabel(choice) + (stats.cooldownUntil > Date.now() ? ' (cooldown)' : ''), false);
    opt.style.flex = '1 1 40%';
    opt.dataset.location = choice;
    opt.onclick = () => {
      switchEtherLocation(choice);
      picker.remove();
      if (typeof syncControls === 'function') syncControls();
    };
    picker.appendChild(opt);
  }
  container.appendChild(picker);
}

function renderEtherLocationStop() {
  if (typeof document === 'undefined') return;
  const card = document.getElementById('ether-card');
  if (!card) return;
  rolloverEtherLocationDay();
  syncEtherLocationActive();
  const store = loadEtherLocationStore();
  const loc = getEtherTradingLocation() || 'unassigned';
  const stats = getEtherLocationStats(loc);
  enforceEtherDailyHalt();
  syncEtherZoneSelector();

  const switches = Math.max(0, store.autoSwitchCount - (Number(store.breakerSwitchBase) || 0));
  const statsEl = document.getElementById('ether-location-stats');
  if (statsEl) {
    const line = (loc === 'unassigned' ? 'No zone' : etherLocationLabel(loc)) + ': ' +
      stats.wins + 'W / ' + stats.losses + 'L · Streak: ' + stats.consecutiveLosses + 'L · Switches: ' + switches + '/3';
    if (statsEl.textContent !== line) statsEl.textContent = line;
    statsEl.title = 'Today: ' + store.dailyWins + 'W / ' + store.dailyLosses + 'L';
  }
  const toggle = document.getElementById('ether-auto-switch');
  if (toggle) {
    const label = 'Auto-Switch: ' + (store.autoSwitchEnabled ? 'ON' : 'OFF');
    if (toggle.textContent !== label) toggle.textContent = label;
    toggle.setAttribute('aria-pressed', String(store.autoSwitchEnabled));
    toggle.style.color = store.autoSwitchEnabled ? '#2fbf71' : '#8a93a6';
  }

  let kind = '';
  let message = '';
  if (store.dailyHalted) {
    kind = 'daily';
    message = 'Daily stop: ' + store.dailyHaltReason + '. Auto paused for safety.';
  } else if (stats.stopped) {
    kind = 'manual';
    message = etherLocationMessage(loc);
  } else if (store.lastSwitchEvent && !store.switchBannerDismissed) {
    const e = store.lastSwitchEvent;
    kind = 'auto';
    message = 'Auto-switched ' + etherLocationLabel(e.fromZone) + ' → ' + etherLocationLabel(e.toZone) +
      ' (' + e.reason + '). Set PO TZ: ' + (e.timezone || etherLocationShortTz(e.toZone));
  }

  let banner = document.getElementById('ether-location-stop');
  if (!kind) {
    if (banner) banner.remove();
    return;
  }
  const signature = [kind, message, loc, store.day, store.autoSwitchCount].join('|');
  if (banner && banner.dataset.signature === signature) return;
  if (banner) banner.remove();

  banner = document.createElement('div');
  banner.id = 'ether-location-stop';
  banner.dataset.signature = signature;
  banner.setAttribute('role', kind === 'auto' ? 'status' : 'alert');
  const colors = kind === 'auto'
    ? 'background:#302817;border:1px solid #e6b34d;color:#ffe7ad;'
    : 'background:#3a1d24;border:1px solid #ef4d4d;color:#ffd6d6;';
  banner.style.cssText = 'margin-top:8px;padding:8px;border-radius:8px;' + colors + 'font-size:12px;line-height:1.4';
  const text = document.createElement('div');
  text.className = 'ether-location-stop-text';
  text.textContent = message;
  banner.appendChild(text);

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:6px';
  const switchButton = makeEtherLocationButton('ether-location-switch', 'Switch location', kind !== 'auto');
  switchButton.onclick = () => toggleEtherLocationPicker(banner);
  actions.appendChild(switchButton);

  if (kind === 'auto') {
    const dismiss = makeEtherLocationButton('ether-location-dismiss', 'Dismiss', false);
    dismiss.onclick = () => {
      loadEtherLocationStore().switchBannerDismissed = true;
      saveEtherLocationStore();
      renderEtherLocationStop();
    };
    actions.appendChild(dismiss);
  } else if (kind === 'daily') {
    const reset = makeEtherLocationButton('ether-location-reset', 'Reset & resume', false);
    reset.onclick = () => resetEtherDailyStop(true);
    actions.appendChild(reset);
  }
  banner.appendChild(actions);
  const tz = document.getElementById('ether-timezone');
  if (tz && tz.parentNode === card) card.insertBefore(banner, tz);
  else card.appendChild(banner);
}

// The card's target-zone selector uses "asia" for Asia / Manila and "tokyo" for Asia / Tokyo.
function etherLocationFromSelector(value) {
  if (value === 'asia') return 'manila';
  if (value === 'tokyo') return 'asia';
  return value;
}

function bindEtherZoneSelector() {
  if (typeof document === 'undefined') return;
  const zone = document.getElementById('ether-zone');
  if (!zone || zone.dataset.etherLocationBound === '1') return;
  zone.dataset.etherLocationBound = '1';
  zone.addEventListener('change', () => {
    const value = zone.value;
    if (!value) return;
    switchEtherLocation(etherLocationFromSelector(value));
    syncEtherZoneSelector();
  });
}

function syncEtherZoneSelector() {
  if (typeof document === 'undefined') return;
  bindEtherZoneSelector();
  const zone = document.getElementById('ether-zone');
  if (!zone) return;
  const loc = getEtherTradingLocation();
  if (!loc) return;
  const options = [...zone.options].map(o => o.value);
  let value = loc === 'asia' ? 'tokyo' : loc;
  if (loc === 'europe' && zone.value === 'Europe TRY') value = 'Europe TRY';
  if (loc === 'manila' && zone.value === 'asia') value = 'asia';
  else if (loc === 'manila' && !options.includes('manila') && options.includes('asia')) value = 'asia';
  if (options.includes(value) && zone.value !== value) zone.value = value;
}

function focusEtherZoneSelector() {
  if (typeof document === 'undefined') return;
  const zone = document.getElementById('ether-zone');
  if (!zone) return;
  try { zone.focus(); } catch (e) {}
  if (typeof zone.showPicker === 'function') {
    try { zone.showPicker(); } catch (e) {}
  }
}

function wrapEtherLocationHooks() {
  if (etherLocationWrapped) return;
  etherLocationWrapped = true;

  if (typeof recordEtherPairResult === 'function') {
    const originalRecord = recordEtherPairResult;
    recordEtherPairResult = function(pair, result, location) {
      const stats = originalRecord(pair, result);
      if (result === 'win' || result === 'loss') {
        try { recordEtherLocationResult(result, location || undefined); } catch (e) { console.warn('Ether location stop:', e && e.message); }
      }
      return stats;
    };
  }

  if (typeof setCountryProfile === 'function') {
    const originalProfile = setCountryProfile;
    setCountryProfile = function(key) {
      const before = getEtherTradingLocation();
      const ok = originalProfile(key);
      if (ok && !etherLocationApplyingSwitch) {
        const after = getEtherTradingLocation();
        if (before && after && before !== after) noteEtherLocationSwitch(before, after);
        else syncEtherLocationActive();
      }
      return ok;
    };
  }

  if (typeof setTargetCountry === 'function') {
    const originalTarget = setTargetCountry;
    setTargetCountry = function(country) {
      const before = getEtherTradingLocation();
      const ok = originalTarget(country);
      if (ok && !etherLocationApplyingSwitch) {
        const after = getEtherTradingLocation();
        if (before && after && before !== after) noteEtherLocationSwitch(before, after);
        else syncEtherLocationActive();
      }
      return ok;
    };
  }

  if (typeof confirmEtherTrade === 'function') {
    const originalConfirm = confirmEtherTrade;
    confirmEtherTrade = function(signal, trade) {
      const stop = checkEtherLocationStop();
      if (!stop.allowed) return { ok: false, reason: stop.reason };
      if (trade && trade.location && trade.location !== (getEtherTradingLocation() || 'unassigned')) {
        return { ok: false, reason: 'Target zone changed' };
      }
      return originalConfirm(signal, trade);
    };
  }
}

wrapEtherLocationHooks();
try { syncEtherLocationActive(); } catch (e) {}

if (typeof window !== 'undefined') {
  window.EtherLocationStop = {
    recordEtherLocationResult,
    checkEtherLocationStop,
    isEtherLocationStopped,
    switchEtherLocation,
    renderEtherLocationStop,
    getEtherTradingLocation,
    etherLocationMessage,
    getEtherLocationStats,
    pickEtherNextLocation,
    setEtherAutoSwitchEnabled,
    resetEtherDailyStop
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ETHER_LOCATION_STOP_KEY,
    ETHER_LOCATION_LOSS_LIMIT,
    etherLocationDay,
    etherLocationLabel,
    etherLocationMessage,
    getEtherTradingLocation,
    recordEtherLocationResult,
    checkEtherLocationStop,
    isEtherLocationStopped,
    switchEtherLocation,
    noteEtherLocationSwitch,
    rolloverEtherLocationDay,
    getEtherLocationStats,
    renderEtherLocationStop,
    pickEtherNextLocation
  };
}
