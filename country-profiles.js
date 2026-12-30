/* Ether 3.5.0 - Country Profiles & Timezone Lock */
const COUNTRY_PROFILES = {
  europe: {
    name: 'Europe / Berlin', 
    timezone: 'Europe/Berlin', 
    utcOffset: 1, 
    dstOffset: 2, 
    activeWindow: { start: '12:00', end: '16:00' }, 
    minPayout: 90 
  },
  us: {
    name: 'US / New York', 
    timezone: 'America/New_York', 
    utcOffset: -5, 
    dstOffset: -4, 
    activeWindow: { start: '09:30', end: '16:00' }, 
    minPayout: 90 
  },
  asia: {
    name: 'Asia / Manila', 
    timezone: 'Asia/Manila', 
    utcOffset: 8, 
    dstOffset: 8, 
    activeWindow: { start: '21:00', end: '01:00' }, 
    minPayout: 85 
  },
  oceania: {
    name: 'Australia / Sydney', 
    timezone: 'Australia/Sydney', 
    utcOffset: 10, 
    dstOffset: 11, 
    activeWindow: { start: '10:00', end: '16:00' }, 
    minPayout: 88 
  }
 };

// Additional Europe variant, using the same Berlin session as Europe.
COUNTRY_PROFILES.europe_try = {
  ...COUNTRY_PROFILES.europe,
  name: 'Europe TRY'
};

function normalizeEtherZone(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = value.trim().toLowerCase().replace(/[\s_/-]+/g, ' ');
  const aliases = {
    'europe': 'europe',
    'europe berlin': 'europe',
    'europe try': 'europe',
    'euro': 'europe',
    'eu': 'europe',
    'de': 'europe',
    'germany': 'europe',
    'berlin': 'europe',
    'europe berlin winter': 'europe',
    'europe berlin summer': 'europe',
    'us': 'us',
    'usa': 'us',
    'us east': 'us',
    'us new york': 'us',
    'new york': 'us',
    'asia': 'asia',
    'tokyo': 'asia',
    'asia tokyo': 'asia',
    'manila': 'manila',
    'manila ph': 'manila',
    'asia manila': 'manila',
    'ph': 'manila',
    'oceania': 'oceania',
    'sydney': 'oceania',
    'australia': 'oceania',
    'oceania sydney': 'oceania',
    'australia sydney': 'oceania'
  };
  if (Object.prototype.hasOwnProperty.call(aliases, normalized)) return aliases[normalized];
  if (/^europe(?: |$)/.test(normalized)) return 'europe';

  const timezoneMap = {
    'Europe/Berlin': 'europe',
    'America/New_York': 'us',
    'Asia/Tokyo': 'asia',
    'Asia/Manila': 'manila',
    'Australia/Sydney': 'oceania'
  };
  if (Object.prototype.hasOwnProperty.call(timezoneMap, value)) return timezoneMap[value];
  if (typeof SESSIONS !== 'undefined') {
    const key = Object.keys(SESSIONS).find(k => k === value || SESSIONS[k].timezone === value);
    if (key) return key;
  }
  if (Object.prototype.hasOwnProperty.call(COUNTRY_PROFILES, value)) {
    const tz = COUNTRY_PROFILES[value].timezone;
    return timezoneMap[tz] || null;
  }
  return null;
}

function saveEtherTargetZone(zone, selected = zone) {
  const key = normalizeEtherZone(zone);
  if (!key) return false;
  try {
    localStorage.setItem('etherTargetZone', JSON.stringify({ selected: selected, zone: key }));
    console.log('[Ether] Target zone saved:', selected, key);
    return true;
  } catch (e) {
    console.warn('[Ether] Could not save target zone:', e.message);
    return false;
  }
}

let currentProfile = null;
let locationLocked = false;

function setCountryProfile(key) {
  if (!Object.prototype.hasOwnProperty.call(COUNTRY_PROFILES, key)) {
    const zone = normalizeEtherZone(key);
    if (!zone) return false;
    if (/^europe[\s_/-]+try$/i.test(String(key).trim())) key = 'europe_try';
    else {
      const profileByZone = { europe: 'europe', us: 'us', manila: 'asia', oceania: 'oceania' };
      key = profileByZone[zone];
    }
  }
  if (!key || !Object.prototype.hasOwnProperty.call(COUNTRY_PROFILES, key)) return false;
  currentProfile = COUNTRY_PROFILES[key];
  locationLocked = true;
  try { localStorage.setItem('etherProfile', JSON.stringify({ key, locked: true })); } catch(e) {}
  saveEtherTargetZone(COUNTRY_PROFILES[key].timezone, key === 'europe_try' ? 'Europe TRY' : key);
  if (typeof notifyPocketOptionTz === 'function') notifyPocketOptionTz('profile');
  return true;
}

function getProfile() {
  return currentProfile;
}

function clearCountryProfile() {
  currentProfile = null;
  locationLocked = false;
  try { localStorage.removeItem('etherProfile'); } catch(e) {}
}

function isWithinActiveWindow() {
  if (!currentProfile) return false;
  const now = new Date();
  const opts = { timeZone: currentProfile.timezone, hour: '2-digit', minute: '2-digit', hour12: false };
  const parts = new Intl.DateTimeFormat('en-GB', opts).formatToParts(now);
  const hour = parseInt(parts.find(p => p.type === 'hour').value);
  const minute = parseInt(parts.find(p => p.type === 'minute').value);
  const current = hour * 60 + minute;
  const start = parseInt(currentProfile.activeWindow.start.split(':')[0]) * 60 + parseInt(currentProfile.activeWindow.start.split(':')[1]);
  const end = parseInt(currentProfile.activeWindow.end.split(':')[0]) * 60 + parseInt(currentProfile.activeWindow.end.split(':')[1]);
  if (start < end) return current >= start && current <= end;
  return current >= start || current <= end;
}

function checkCountryProfileLock() {
  if (typeof isSessionOverride === 'function' && isSessionOverride()) return { ok: true, reason: 'session override' };
  if (!locationLocked || !currentProfile) return { ok: true, reason: 'no lock' };
  if (!isWithinActiveWindow()) {
    return { ok: false, reason: 'Location mismatch. Today is set for ' + currentProfile.name + '. Trading blocked.' };
  }
  return { ok: true, reason: 'within window' };
}

try {
  const s = localStorage.getItem('etherProfile');
  const data = s ? JSON.parse(s) : null;
  if (data && data.key && COUNTRY_PROFILES[data.key]) {
    currentProfile = COUNTRY_PROFILES[data.key];
    locationLocked = !!data.locked;
  }
} catch(e) {}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { COUNTRY_PROFILES, setCountryProfile, getProfile, isWithinActiveWindow, checkLocationLock: checkCountryProfileLock };
}
