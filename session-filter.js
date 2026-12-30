/**
 * Ether 3.5.0 - Session Filter Module
 * Country/timezone-based trading session control.
 * Bot only activates during the set active window for the target country.
 */

const SESSIONS = {
  europe: {
    timezone: 'Europe/Berlin',  // CET UTC+1 winter, UTC+2 summer
    offset: 1,                  // winter offset; +1 in DST
    windowStart: 12,            // 12:00 Berlin = London-NY overlap start
    windowEnd: 16,              // 16:00 Berlin = overlap end
    phTime: '18:00-22:00',      // 6 PM - 10 PM Philippine time
    pocketOptionTz: 'Pocket Option TZ: UTC+1 (Berlin winter) / UTC+2 (summer)'
  },
  us: {
    timezone: 'America/New_York', // EST UTC-5 winter, UTC-4 summer
    offset: -5,
    windowStart: 8,             // 8 AM ET
    windowEnd: 12,              // 12 PM ET
    phTime: '21:00-01:00',
    pocketOptionTz: 'Pocket Option TZ: UTC-5 (EST) / UTC-4 (EDT)'
  },
  asia: {
    timezone: 'Asia/Tokyo',     // JST UTC+9
    offset: 9,
    windowStart: 9,             // 9 AM JST
    windowEnd: 15,              // 3 PM JST
    phTime: '08:00-14:00',
    pocketOptionTz: 'Pocket Option TZ: UTC+9 (Tokyo)'
  },
  manila: {
    timezone: 'Asia/Manila',
    offset: 8,
    windowStart: 21,
    windowEnd: 1,
    phTime: '21:00-01:00',
    pocketOptionTz: 'Pocket Option TZ: UTC+8'
  },
  oceania: {
    timezone: 'Australia/Sydney',
    offset: 10,
    windowStart: 10,
    windowEnd: 16,
    phTime: '08:00-14:00 (winter) / 07:00-13:00 (summer)',
    pocketOptionTz: 'Pocket Option TZ: UTC+10 (Sydney winter) / UTC+11 (summer)'
  }
};

let pocketOptionTzSource = null;

function formatPocketOptionTz(zoneKey) {
  let key = zoneKey;
  if (typeof key !== 'string' || !key) return 'Pocket Option TZ: no target zone selected';
  if (!Object.prototype.hasOwnProperty.call(SESSIONS, key) && typeof normalizeEtherZone === 'function') {
    key = normalizeEtherZone(key) || key;
  }
  if (!Object.prototype.hasOwnProperty.call(SESSIONS, key)) {
    key = Object.keys(SESSIONS).find(k => SESSIONS[k].timezone === zoneKey);
  }
  const session = key && Object.prototype.hasOwnProperty.call(SESSIONS, key) ? SESSIONS[key] : null;
  if (!session) return 'Pocket Option TZ: unknown zone';
  if (typeof session.pocketOptionTz === 'string' && session.pocketOptionTz) return session.pocketOptionTz;
  if (typeof session.offset === 'number' && Number.isFinite(session.offset)) {
    const abs = Math.abs(session.offset);
    const hours = Math.floor(abs);
    const minutes = Math.round((abs - hours) * 60);
    return 'Pocket Option TZ: UTC' + (session.offset < 0 ? '-' : '+') + hours +
      (minutes ? ':' + String(minutes).padStart(2, '0') : '');
  }
  return 'Pocket Option TZ: unknown zone';
}

function getExpectedPocketOptionOffset(zoneKey, now) {
  let key = zoneKey;
  if (typeof key !== 'string' || !key) return null;
  if (!Object.prototype.hasOwnProperty.call(SESSIONS, key)) {
    const byZone = Object.keys(SESSIONS).find(k => SESSIONS[k].timezone === key);
    key = byZone || (typeof normalizeEtherZone === 'function' ? normalizeEtherZone(key) : null);
  }
  if (!key || !Object.prototype.hasOwnProperty.call(SESSIONS, key)) return null;
  const timezone = SESSIONS[key].timezone;
  const date = now == null ? new Date() : new Date(now);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const get = type => Number(parts.find(p => p.type === type).value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  const utc = Math.floor(date.getTime() / 1000) * 1000;
  const minutes = Math.round((local - utc) / 60000);
  const offsetHours = minutes / 60;
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const label = 'UTC' + (minutes < 0 ? '-' : '+') + h + (m ? ':' + String(m).padStart(2, '0') : '');
  return { label, offset: label, offsetHours, hours: offsetHours, timezone, toString() { return label; } };
}

function notifyPocketOptionTz(source) {
  if (source) {
    pocketOptionTzSource = source;
    try { localStorage.setItem('etherTimezoneSource', source); } catch (e) {}
  }
  if (typeof window !== 'undefined' && typeof window.updateEtherTimezone === 'function') {
    window.updateEtherTimezone();
  }
}

let currentTarget = null;
let locationLock = true; // require manual override on mismatch

function setTargetCountry(country) {
  const original = country;
  country = typeof normalizeEtherZone === 'function' ? normalizeEtherZone(country) : country;
  if (!country || !Object.prototype.hasOwnProperty.call(SESSIONS, country)) {
    console.warn('Ether: Unknown country profile:', original);
    return false;
  }
  currentTarget = country;
  try {
    localStorage.setItem('etherTargetCountry', JSON.stringify(country));
  } catch (e) {
    console.warn('Ether: storage set failed', e.message);
  }
  if (typeof saveEtherTargetZone === 'function') saveEtherTargetZone(country, original);
  notifyPocketOptionTz('session');
  return true;
}

function getTargetCountry() {
  return currentTarget;
}

function isInSession(zone) {
  const target = typeof zone === 'string' && zone ? zone : currentTarget;
  if (!target) return true; // no lock set = always active
  const s = SESSIONS[target];
  if (!s) return true;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: s.timezone, hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const hour = parseInt(parts.find(p => p.type === 'hour').value, 10) % 24;
  if (s.windowStart <= s.windowEnd) return hour >= s.windowStart && hour < s.windowEnd;
  return hour >= s.windowStart || hour < s.windowEnd;
}

let etherOverride = false;

function isSessionOverride() {
  try {
    const raw = localStorage.getItem('ether_override');
    const data = raw ? JSON.parse(raw) : null;
    etherOverride = !!(data && data.enabled === true && Number.isFinite(data.ts) &&
      Date.now() >= data.ts && Date.now() - data.ts < 24 * 60 * 60 * 1000);
    if (raw && !etherOverride) localStorage.removeItem('ether_override');
  } catch (e) {
    etherOverride = false;
    try { localStorage.removeItem('ether_override'); } catch (_) {}
  }
  return etherOverride;
}

function toggleSessionOverride() {
  const enabled = !isSessionOverride();
  try {
    if (enabled) localStorage.setItem('ether_override', JSON.stringify({ enabled: true, ts: Date.now() }));
    else localStorage.removeItem('ether_override');
    etherOverride = enabled;
  } catch (e) {
    console.warn('Ether: override storage failed', e.message);
  }
  const result = isSessionOverride();
  notifyPocketOptionTz();
  return result;
}

isSessionOverride();

function checkLocationLock() {
  if (isSessionOverride()) return { allowed: true };
  if (!locationLock || !currentTarget) return { allowed: true };
  const inSession = isInSession();
  if (!inSession) {
    const s = SESSIONS[currentTarget];
    return {
      allowed: false,
      message: 'Location mismatch. Today is set for ' + currentTarget.toUpperCase() +
               '. Active window: ' + s.phTime + ' PH time. Trading blocked.'
    };
  }
  return { allowed: true };
}

function getSessionStatus() {
  if (isSessionOverride()) return { active: true, label: 'Session override active' };
  if (!currentTarget) return { active: true, label: 'No country lock' };
  const s = SESSIONS[currentTarget];
  const inSession = isInSession();
  return {
    active: inSession,
    label: inSession
      ? 'In session: ' + currentTarget.toUpperCase() + ' (' + s.phTime + ' PH)'
      : 'Outside session: ' + currentTarget.toUpperCase() + '. Next window: ' + s.phTime + ' PH'
  };
}

function parseEtherStoredZone(raw) {
  if (!raw) return null;
  let value = raw;
  try { value = JSON.parse(raw); } catch (e) {}
  if (value && typeof value === 'object') value = value.zone || value.key || value.selected;
  return typeof value === 'string' ? normalizeEtherZone(value) : null;
}

function readSavedEtherTargetZone() {
  try {
    const unified = localStorage.getItem('etherTargetZone');
    const saved = parseEtherStoredZone(unified);
    if (saved) return saved;
    const source = localStorage.getItem('etherTimezoneSource');
    const rawProfile = localStorage.getItem('etherProfile');
    let profile = parseEtherStoredZone(rawProfile);
    try {
      const legacy = rawProfile ? JSON.parse(rawProfile) : null;
      if (legacy && typeof COUNTRY_PROFILES !== 'undefined' &&
          Object.prototype.hasOwnProperty.call(COUNTRY_PROFILES, legacy.key)) {
        profile = normalizeEtherZone(COUNTRY_PROFILES[legacy.key].timezone);
      }
    } catch (e) {}
    const target = parseEtherStoredZone(localStorage.getItem('etherTargetCountry'));
    if (source === 'profile') return profile || target;
    return target || profile;
  } catch (e) {
    return null;
  }
}

// Load saved target on start
try {
  currentTarget = parseEtherStoredZone(localStorage.getItem('etherTargetCountry'));
  const saved = readSavedEtherTargetZone();
  if (saved) currentTarget = saved;
} catch (e) { /* storage unavailable */ }

try {
  const savedSource = localStorage.getItem('etherTimezoneSource');
  if (savedSource === 'profile' || savedSource === 'session') pocketOptionTzSource = savedSource;
} catch (e) {}

function getActivePocketOptionZone() {
  const saved = readSavedEtherTargetZone();
  if (saved) return saved;
  const profile = typeof getProfile === 'function' ? getProfile() : null;
  if (profile && (pocketOptionTzSource === 'profile' || !currentTarget)) {
    return Object.keys(SESSIONS).find(k => SESSIONS[k].timezone === profile.timezone) || null;
  }
  if (currentTarget && Object.prototype.hasOwnProperty.call(SESSIONS, currentTarget)) return currentTarget;
  return null;
}

function getActivePocketOptionTz() {
  const key = getActivePocketOptionZone();
  if (key) return formatPocketOptionTz(key);
  if (typeof getProfile === 'function' && getProfile()) return 'Pocket Option TZ: unknown zone';
  return formatPocketOptionTz(null);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SESSIONS, getExpectedPocketOptionOffset, formatPocketOptionTz, getActivePocketOptionTz, setTargetCountry, getTargetCountry, toggleSessionOverride };
}

// Expose for content.js
if (typeof window !== 'undefined') {
  window.getExpectedPocketOptionOffset = getExpectedPocketOptionOffset;
  window.getActivePocketOptionZone = getActivePocketOptionZone;
  window.formatPocketOptionTz = formatPocketOptionTz;
  window.getActivePocketOptionTz = getActivePocketOptionTz;
  window.EtherSession = {
    setTargetCountry,
    getTargetCountry,
    isInSession,
    checkLocationLock,
    getSessionStatus,
    isSessionOverride,
    toggleSessionOverride,
    formatPocketOptionTz,
    getActivePocketOptionTz,
    SESSIONS
  };
}
