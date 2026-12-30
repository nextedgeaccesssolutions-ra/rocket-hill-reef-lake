const state = { ticks: [], trades: [], wins: 0, losses: 0, streak: 0, paused: false, mode: 'demo', auto: false, duration: 3, payout: 0, pair: '', lastSignal: null, cooldownUntil: 0 };

try { const s = localStorage.getItem('etherState'); if (s) Object.assign(state, JSON.parse(s)); } catch(e) {}
// Start each page load with fresh market data.
state.ticks = [];
state.auto = state.auto === true;
// The per-location edge-break rules replace the legacy global three-loss pause.
if (typeof recordEtherLocationResult === 'function' && !state.locationSwitchMigrated) {
  state.paused = false;
  state.locationSwitchMigrated = true;
}
let tradeInFlight = false;
memoryBag.load();
function save() { try { localStorage.setItem('etherState', JSON.stringify(state)); } catch(e) {} }

// ---- Ether 3.5.9: live Pocket Option timezone sync ----
let etherTzSyncBusy = false;
let etherTzTip = null;

function formatEtherTzOffset(hours) {
  const n = Number(hours) || 0;
  const abs = Math.abs(n);
  const h = Math.floor(abs);
  const m = Math.round((abs - h) * 60);
  return 'UTC' + (n < 0 ? '-' : '+') + h + (m ? ':' + String(m).padStart(2, '0') : '');
}

function parseEtherTzOffset(text, allowBare) {
  const s = String(text == null ? '' : text).replace(/[−–—]/g, '-');
  let m = s.match(/\b(?:UTC|GMT)\s*([+-]\s*\d{1,2}(?::\d{2})?)/i);
  let raw = m ? m[1].replace(/\s/g, '') : null;
  if (!raw && allowBare && /^\s*[+-]?\d{1,2}(?::\d{2})?\s*$/.test(s)) {
    raw = s.trim();
    if (!/^[+-]/.test(raw)) raw = '+' + raw;
  }
  if (!raw) {
    if (/\b(?:UTC|GMT)\b/i.test(s) && /^\s*(?:\d{1,2}:\d{2}(?::\d{2})?\s*)?\(?\s*(?:UTC|GMT)\s*\)?\s*$/i.test(s)) {
      return { label: 'UTC+0', offsetHours: 0 };
    }
    return null;
  }
  const p = raw.match(/^([+-])(\d{1,2})(?::(\d{2}))?$/);
  if (!p) return null;
  const h = Number(p[2]), min = Number(p[3] || 0);
  if (h > 14 || min >= 60) return null;
  const offsetHours = (p[1] === '-' ? -1 : 1) * (h + min / 60) || 0;
  return { label: formatEtherTzOffset(offsetHours), offsetHours };
}

function etherTzIgnored(el) {
  if (!el || !el.closest) return true;
  return !!el.closest('#ether-card, #ether-qc-panel, [id^="ether-"], script, style, noscript, template');
}

function etherTzVisible(el) {
  if (!el || !el.isConnected || etherTzIgnored(el)) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function etherTzDescriptor(el) {
  return [el.id || '', typeof el.className === 'string' ? el.className : (el.getAttribute('class') || ''),
    el.getAttribute('data-qa') || '', el.getAttribute('data-test') || '',
    el.getAttribute('aria-label') || '', el.getAttribute('name') || ''].join(' ');
}

function readPocketOptionTimezone() {
  if (!document.body) return null;
  const candidates = new Map();
  const add = (el, text) => {
    if (!el || candidates.has(el) || !etherTzVisible(el)) return;
    if (el.closest('[role="option"], option, [role="listbox"]')) return;
    const parsed = parseEtherTzOffset(text);
    if (!parsed) return;
    let score = 0;
    const desc = etherTzDescriptor(el);
    const parentDesc = el.parentElement ? etherTzDescriptor(el.parentElement) : '';
    if (/\d{1,2}:\d{2}/.test(text)) score += 50;
    if (/clock|timezone|time-zone|time_zone/i.test(desc)) score += 30;
    else if (/time/i.test(desc)) score += 15;
    if (/clock|timezone|time-zone|time_zone/i.test(parentDesc)) score += 20;
    else if (/time/i.test(parentDesc)) score += 8;
    if (el.closest('.deals, [class*="deals-list"]')) score -= 40;
    score -= Math.min(20, String(text).length / 20);
    candidates.set(el, Object.assign({}, parsed, { element: el, score }));
  };

  const selector = '[class*="time"], [class*="clock"], [class*="timezone"], [class*="TimeZone"], [class*="Clock"], [data-qa*="time"], [data-timezone], [data-utc]';
  for (const el of document.querySelectorAll(selector)) {
    if (etherTzIgnored(el)) continue;
    let text = '';
    if (el.tagName === 'SELECT') {
      const option = el.options[el.selectedIndex];
      text = option ? option.textContent : '';
      if (!parseEtherTzOffset(text) && /timezone|time-zone|time_zone/i.test(etherTzDescriptor(el))) {
        const p = parseEtherTzOffset(el.value, true);
        if (p) text = p.label;
      }
    } else if (el.tagName === 'INPUT') {
      text = el.value;
    } else {
      text = el.textContent || '';
    }
    if (text.length <= 160) add(el, text);
    if (!candidates.has(el)) {
      const attr = el.getAttribute('data-timezone') || el.getAttribute('data-utc') || el.getAttribute('title') || '';
      if (attr.length <= 160) add(el, attr);
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const value = node.nodeValue || '';
    if (!/(?:UTC|GMT)/i.test(value)) continue;
    const el = node.parentElement;
    if (!el || etherTzIgnored(el)) continue;
    let text = value.trim();
    if (!parseEtherTzOffset(text) && el.textContent.length <= 160) text = el.textContent.trim();
    if (el.parentElement && !/\d{1,2}:\d{2}/.test(text)) {
      const parentText = (el.parentElement.textContent || '').trim();
      if (parentText.length <= 60 && /\d{1,2}:\d{2}/.test(parentText)) text = parentText;
    }
    if (text.length <= 160) add(el, text);
  }

  let best = null;
  for (const c of candidates.values()) {
    if (!best || c.score > best.score ||
        (c.score === best.score && best.element.contains(c.element))) best = c;
  }
  return best ? { label: best.label, offsetHours: best.offsetHours, element: best.element } : null;
}

function getEtherTzSyncMode() {
  try {
    return localStorage.getItem('ether_tz_sync_mode') === 'manila' ? 'manila' : 'zone';
  } catch (e) {
    return typeof window !== 'undefined' && window.__etherTzMode === 'manila' ? 'manila' : 'zone';
  }
}

function getEtherDesiredTz() {
  if (typeof getExpectedPocketOptionOffset !== 'function') return null;
  const key = getEtherTzSyncMode() === 'manila' ? 'manila' :
    (typeof getActivePocketOptionZone === 'function' ? getActivePocketOptionZone() : null);
  return key ? getExpectedPocketOptionOffset(key, new Date()) : null;
}

function etherTzSafeControl(el) {
  if (!el || !etherTzVisible(el) || el.disabled) return false;
  if (el.closest('.btn-call, .btn-put, [data-qa="call-button"], [data-qa="put-button"], .block--bet-amount, .block--expiration-inputs')) return false;
  const link = el.closest('a[href]');
  if (link) {
    const href = link.getAttribute('href') || '';
    if (href && href !== '#' && !/^javascript:/i.test(href)) return false;
  }
  return !/^(buy|sell|higher|lower|call|put)$/i.test((el.textContent || '').trim());
}

function etherTzTimezoneSelects() {
  return [...document.querySelectorAll('select')].filter(el => {
    if (etherTzIgnored(el) || el.disabled) return false;
    const options = [...el.options];
    const count = options.filter(o => parseEtherTzOffset(o.textContent) || parseEtherTzOffset(o.value)).length;
    const named = /timezone|time-zone|time_zone|time zone/i.test(etherTzDescriptor(el));
    return count >= 2 || (named && options.length > 0);
  });
}

function findEtherTzOption(expected, live) {
  const selector = '[role="option"], [role="menuitem"], [role="menuitemradio"], li, button, [data-timezone], [data-offset], [class*="timezone"] *, [class*="time-zone"] *, [class*="dropdown"] *, [class*="modal"] *, [class*="dops"] *, [role="dialog"] *, [role="listbox"] *';
  const scopes = new Set(document.querySelectorAll(selector));
  if (live && live.element && live.element.parentElement) {
    const parent = live.element.parentElement;
    if (parent !== document.body && (parent.textContent || '').length < 3000) {
      for (const el of parent.querySelectorAll('*')) scopes.add(el);
    }
  }
  const matches = [];
  for (const el of scopes) {
    if (!etherTzSafeControl(el)) continue;
    if (live && (el === live.element || el.contains(live.element) || live.element.contains(el))) continue;
    if (el.tagName === 'SELECT' || el.tagName === 'OPTION') continue;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length > 100) continue;
    let parsed = parseEtherTzOffset(text);
    if (!parsed) {
      const attr = el.getAttribute('data-timezone') || el.getAttribute('data-offset');
      if (attr) parsed = parseEtherTzOffset(attr, true);
    }
    if (!parsed || parsed.offsetHours !== expected.offsetHours) continue;
    // Only accept a single offset; containers holding several options are not choices.
    const offsets = text.match(/\b(?:UTC|GMT)\s*[+-−]?\s*\d{0,2}/gi) || [];
    if (offsets.length > 1) continue;
    matches.push(el);
  }
  return matches.find(el => !matches.some(other => other !== el && el.contains(other))) || null;
}

function findEtherTzControls(live) {
  const controls = [];
  const add = el => {
    if (el && !controls.includes(el) && etherTzSafeControl(el)) controls.push(el);
  };
  const explicit = document.querySelectorAll('[class*="timezone"], [class*="time-zone"], [class*="time_zone"], [class*="TimeZone"], [data-qa*="timezone"], [data-qa*="time-zone"], [aria-label*="timezone" i], [aria-label*="time zone" i]');
  for (const el of explicit) {
    if (el.tagName === 'SELECT' || el.closest('[role="option"], [role="listbox"]')) continue;
    const nested = el.querySelector('button, [role="button"], [role="combobox"], [aria-haspopup]');
    add(nested && etherTzSafeControl(nested) ? nested : el);
  }
  if (live && live.element) {
    const clock = live.element;
    const clickable = clock.closest('button, [role="button"], [role="combobox"], [aria-haspopup]');
    if (clickable) add(clickable);
    else add(clock);
    const parent = clock.parentElement;
    if (parent && parent !== document.body && (parent.textContent || '').length <= 160) {
      for (const b of parent.querySelectorAll('button, [role="button"], [aria-haspopup]')) add(b);
    }
  }
  return controls.slice(0, 2);
}

async function syncPocketOptionTimezone() {
  if (etherTzSyncBusy) return false;
  const expected = getEtherDesiredTz();
  if (!expected) return false;
  etherTzSyncBusy = true;
  etherTzTip = null;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  let success = false;
  try {
    const live = readPocketOptionTimezone();
    if (live && live.offsetHours === expected.offsetHours) {
      success = true;
      return true;
    }

    const chooseSelect = () => {
      for (const select of etherTzTimezoneSelects()) {
        const option = [...select.options].find(o => {
          if (o.disabled) return false;
          const p = parseEtherTzOffset(o.textContent) || parseEtherTzOffset(o.value, true);
          return p && p.offsetHours === expected.offsetHours;
        });
        if (option) {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
          setter.call(select, option.value);
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
      }
      return false;
    };

    const choose = async () => {
      if (chooseSelect()) {
        await delay(100);
        return true;
      }
      const option = findEtherTzOption(expected, readPocketOptionTimezone() || live);
      if (option) {
        option.click();
        await delay(100);
        return true;
      }
      return false;
    };

    let selected = await choose();
    if (!selected) {
      const controls = findEtherTzControls(live);
      for (const control of controls) {
        if (!etherTzSafeControl(control)) continue;
        control.click();
        for (let i = 0; i < 3 && !selected; i++) {
          await delay(100);
          selected = await choose();
        }
        if (selected) break;
      }
    }
    if (selected) {
      await delay(100);
      const after = readPocketOptionTimezone();
      success = !after || after.offsetHours === expected.offsetHours;
    }
    if (!success) {
      window.open('https://pocketoption.com/en/cabinet/profile/', '_blank', 'noopener');
      etherTzTip = { text: 'Set Pocket Option Timezone to ' + expected.label, until: Date.now() + 15000 };
    }
    return success;
  } catch (e) {
    console.warn('Ether timezone sync:', e);
    window.open('https://pocketoption.com/en/cabinet/profile/', '_blank', 'noopener');
    etherTzTip = { text: 'Set Pocket Option Timezone to ' + expected.label, until: Date.now() + 15000 };
    return false;
  } finally {
    etherTzSyncBusy = false;
    renderEtherLiveTimezone();
  }
}

function renderEtherLiveTimezone() {
  const el = document.getElementById('ether-timezone');
  if (!el) return;
  let panel = document.getElementById('ether-tz-live');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'ether-tz-live';
    panel.style.cssText = 'margin-top:5px;font-size:11px;line-height:1.4';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap">' +
      '<span id="ether-tz-live-status"></span>' +
      '<button type="button" id="ether-tz-sync" style="display:none;padding:2px 7px;border:1px solid #f0a04b;border-radius:5px;background:#0d1424;color:#f0a04b;font-size:10px;cursor:pointer">Sync TZ</button></div>' +
      '<div id="ether-tz-tip" style="display:none;margin-top:4px;color:#f0a04b"></div>';
    el.appendChild(panel);
    panel.querySelector('#ether-tz-sync').onclick = () => { syncPocketOptionTimezone(); };
  }
  let modeButton = document.getElementById('ether-tz-mode');
  if (!modeButton) {
    modeButton = document.createElement('button');
    modeButton.type = 'button';
    modeButton.id = 'ether-tz-mode';
    modeButton.style.cssText = 'display:inline-block;margin:2px 0 0 0;padding:1px 6px;border:1px solid #526078;border-radius:12px;background:#0d1424;color:#E8EDF7;font-size:10px;cursor:pointer;vertical-align:middle';
    const target = document.getElementById('ether-tz-target');
    if (target && target.nextSibling) el.insertBefore(modeButton, target.nextSibling);
    else el.insertBefore(modeButton, panel);
    modeButton.onclick = () => {
      const next = getEtherTzSyncMode() === 'manila' ? 'zone' : 'manila';
      window.__etherTzMode = next;
      try { localStorage.setItem('ether_tz_sync_mode', next); } catch (e) {}
      etherTzTip = null;
      updateEtherTimezone();
    };
  }

  const mode = getEtherTzSyncMode();
  const modeText = mode === 'manila' ? 'TZ: Keep UTC+8' : 'TZ: Match Zone';
  if (modeButton.textContent !== modeText) modeButton.textContent = modeText;
  modeButton.title = 'Switch between the selected zone and Manila UTC+8';

  const expected = getEtherDesiredTz();
  const live = readPocketOptionTimezone();
  const status = document.getElementById('ether-tz-live-status');
  const sync = document.getElementById('ether-tz-sync');
  const tip = document.getElementById('ether-tz-tip');
  let text, color;
  if (!expected) {
    text = live ? 'PO Clock: ' + live.label + ' (select a target zone)' : 'PO Clock: not detected';
    color = '#8a93a6';
  } else if (!live) {
    text = 'PO Clock: not detected (set ' + expected.label + ')';
    color = '#8a93a6';
  } else if (live.offsetHours === expected.offsetHours) {
    text = 'PO Clock: ' + live.label + ' (Synced)';
    color = '#2fbf71';
  } else {
    text = 'PO Clock: ' + live.label + ' ≠ ' + expected.label;
    color = '#f0a04b';
  }
  if (status.textContent !== text) status.textContent = text;
  status.style.color = color;
  const mismatch = !!(expected && live && live.offsetHours !== expected.offsetHours);
  sync.style.display = mismatch ? 'inline-block' : 'none';
  sync.disabled = etherTzSyncBusy;

  if (etherTzTip && (Date.now() > etherTzTip.until || (expected && live && live.offsetHours === expected.offsetHours))) etherTzTip = null;
  const tipText = etherTzTip ? etherTzTip.text : '';
  if (tip.textContent !== tipText) tip.textContent = tipText;
  tip.style.display = tipText ? 'block' : 'none';
}
// ---- end live timezone sync ----

function updateEtherTimezone() {
  const card = document.getElementById('ether-card');
  if (!card) return;
  let el = document.getElementById('ether-timezone');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ether-timezone';
    el.style.cssText = 'margin-top:8px;padding-top:7px;border-top:1px solid #263044;font-size:11px;line-height:1.4;color:#c9b77f;overflow-wrap:anywhere';
    card.appendChild(el);
  }
  const text = typeof window.getActivePocketOptionTz === 'function'
    ? window.getActivePocketOptionTz()
    : 'Pocket Option TZ: unavailable';
  const zoneSelect = document.getElementById('ether-zone');
  if (zoneSelect && typeof window.getActivePocketOptionZone === 'function') {
    let zone = window.getActivePocketOptionZone() || '';
    if (zone === 'asia') zone = 'tokyo';
    try {
      const saved = JSON.parse(localStorage.getItem('etherTargetZone') || 'null');
      if (saved && normalizeEtherZone(saved.zone) === (zone === 'tokyo' ? 'asia' : zone)) {
        if (saved.selected === 'Europe TRY') zone = 'Europe TRY';
        else if (zone === 'manila' && saved.selected === 'asia') zone = 'asia';
      }
    } catch (e) {}
    if (zoneSelect.value !== zone) zoneSelect.value = zone;
  }
  let target = document.getElementById('ether-tz-target');
  if (!target) {
    el.textContent = '';
    target = document.createElement('span');
    target.id = 'ether-tz-target';
    el.appendChild(target);
  }
  if (target.textContent !== text) target.textContent = text;
  try { renderEtherLiveTimezone(); } catch (e) { console.warn('Ether timezone:', e); }
  // Other features append their own status lines; keep the timezone readout last.
  if (card.lastElementChild !== el) card.appendChild(el);
}
window.updateEtherTimezone = updateEtherTimezone;

function syncControls() {
  updateEtherTimezone();
  const button = document.getElementById('ether-auto');
  if (button) {
    button.textContent = 'Auto: ' + (state.auto ? 'ON' : 'OFF');
    button.style.background = state.auto ? '#2fbf71' : '#e6b34d';
  }
  const duration = document.getElementById('ether-dur');
  if (duration) {
    if (typeof ensureEtherDurationOption === 'function') ensureEtherDurationOption(duration, state.duration);
    duration.value = String(state.duration);
  }
  const sessionEl = document.getElementById('ether-session');
  const overrideButton = document.getElementById('ether-override');
  const overridden = isSessionOverride();
  if (sessionEl) {
    const country = checkCountryProfileLock();
    sessionEl.textContent = !overridden && !country.ok ? country.reason : getSessionStatus().label;
  }
  if (overrideButton) {
    overrideButton.textContent = overridden ? 'Override: ON' : 'Override';
    overrideButton.style.background = overridden ? '#2fbf71' : '#0d1424';
    overrideButton.style.color = overridden ? '#070b12' : '#E8EDF7';
  }
  if (typeof renderEtherLocationStop === 'function') renderEtherLocationStop();
  // Keep the timezone readout last, below the location-stop notification.
  updateEtherTimezone();
}

// Stake sizing calculator
let lastSuggestedBalance = null;
let etherStakeAccount = null;
let etherLastBrokerAmount = null;

function parseEtherMoney(text) {
  const t = String(text == null ? '' : text).replace(/[\u00a0\u202f\u2007\u2009]/g, ' ').trim();
  if (!t) return null;
  const matches = [...t.matchAll(/\d+(?:[.,]\d+| \d{3}(?!\d))*/g)]
    .filter(m => !/^\s*%/.test(t.slice(m.index + m[0].length)));
  if (!matches.length) return null;
  let m = matches[0];
  if (matches.length > 1) {
    const currency = matches.filter(x => {
      const before = t.slice(Math.max(0, x.index - 5), x.index);
      const after = t.slice(x.index + x[0].length, x.index + x[0].length + 5);
      return /(?:[$€£₹₽¥]|USD|EUR)\s*$/i.test(before) || /^\s*(?:[$€£₹₽¥]|USD|EUR)/i.test(after);
    });
    if (currency.length !== 1) return null;
    m = currency[0];
  }
  if (/[-−]\s*[$€£₹₽¥]?\s*$/.test(t.slice(0, m.index))) return null;
  let n = m[0].replace(/ /g, '');
  const comma = n.lastIndexOf(',');
  const dot = n.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? ',' : '.';
    n = n.split(decimal === ',' ? '.' : ',').join('').replace(',', '.');
  } else if (comma >= 0) {
    n = /^\d{1,3}(,\d{3})+$/.test(n) ? n.replace(/,/g, '') : n.replace(',', '.');
  } else if ((n.match(/\./g) || []).length > 1) {
    n = /^\d{1,3}(\.\d{3})+$/.test(n) ? n.replace(/\./g, '') : n;
  }
  const value = Number(n);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function etherStakeVisible(el) {
  if (!el || el.closest('#ether-card') || el.id === 'ether-card') return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function etherStakeText(el) {
  if (el.tagName === 'INPUT') return el.value || '';
  if (el.querySelector('#ether-card')) {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('#ether-card').forEach(n => n.remove());
    return (copy.textContent || '').trim();
  }
  return (el.textContent || '').trim();
}

function getEtherStakeAccount() {
  for (const el of document.querySelectorAll('[class*="account-type"], .account-label')) {
    if (!etherStakeVisible(el)) continue;
    const t = etherStakeText(el);
    if (/demo/i.test(t)) return 'demo';
    if (/real|live/i.test(t)) return 'live';
  }
  return null;
}

function readPocketOptionBalance() {
  try {
    const account = getEtherStakeAccount();
    const specific = account === 'live' ? ['.js-balance-real', '.js-balance-demo'] : ['.js-balance-demo', '.js-balance-real'];
    const selectors = [...specific, '.balance-info-block__balance', '[data-hd-show="balance"]',
      '[data-qa="balance"]', '[class*="balance"] .value', '[class*="balance-info"]'];

    const readElement = el => {
      if (!etherStakeVisible(el)) return null;
      const label = String(el.className || '') + ' ' + (el.id || '');
      if (/bonus|profit|payout/i.test(label)) return null;
      // Prefer a dedicated value inside a broader balance container.
      const children = [...el.querySelectorAll('.balance-info-block__balance, [class*="balance__value"], [class*="balance-value"], .value__val, .value, [data-qa="balance"]')]
        .filter(c => etherStakeVisible(c) && !/bonus|profit|payout/i.test(String(c.className || '')));
      for (const child of children.reverse()) {
        const value = parseEtherMoney(etherStakeText(child));
        if (value !== null) return value;
      }
      const text = etherStakeText(el);
      if (!text || text.length > 160) return null;
      return parseEtherMoney(text);
    };

    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (account === 'demo' && el.matches('.js-balance-real')) continue;
        if (account === 'live' && el.matches('.js-balance-demo')) continue;
        const value = readElement(el);
        if (value !== null) return value;
      }
    }

    // Text fallback: labeled balances first, then currency in the page header.
    const candidates = [...new Set(document.querySelectorAll('header *, [class*="header"] *, div, span, p'))];
    const usable = el => {
      if (!etherStakeVisible(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|SELECT|TEXTAREA)$/.test(el.tagName)) return false;
      if (el.closest('.block--bet-amount, [class*="payout"], [class*="profit"], [class*="deal-"], [class*="history"]')) return false;
      const text = etherStakeText(el);
      return text.length > 0 && text.length <= 100;
    };
    const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim();

    for (const el of candidates) {
      const own = ownText(el);
      if (!/^(?:(?:qt|current|demo|real|live|account)\s+)?(?:balance|demo|real|live)(?:\s*:|\s|$)/i.test(own)) continue;
      if (!usable(el)) continue;
      const value = parseEtherMoney(etherStakeText(el));
      if (value !== null) return value;
      const parent = el.parentElement;
      if (parent && parent !== document.body && usable(parent)) {
        const parentValue = parseEtherMoney(etherStakeText(parent));
        if (parentValue !== null) return parentValue;
      }
    }

    let fallback = null;
    for (const el of candidates) {
      const own = ownText(el);
      if (!own || !usable(el)) continue;
      const text = etherStakeText(el);
      const currency = /^(?:(?:USD|EUR)\s*|[$€£₹₽¥]\s*)\d[\d ,.]*$|^\d[\d ,.]*\s*(?:USD|EUR|[$€£₹₽¥])$/i.test(text);
      const grouped = /^\d{1,3}(?:[ ,]\d{3})+(?:[.,]\d{1,2})?$/.test(text);
      if (!currency && !grouped) continue;
      const value = parseEtherMoney(text);
      if (value === null) continue;
      if (el.closest('header, [class*="header"], [class*="account"]')) return value;
      if (fallback === null) fallback = value;
    }
    return fallback;
  } catch (e) {
    return null;
  }
}

function etherStakeRate(duration) {
  const d = Number(duration);
  if (!Number.isFinite(d) || d <= 0) return 0.01;
  if (d < 3) return Math.max(0.005, 0.01 * d / 3);
  if (d <= 5) return 0.01 + (d - 3) * 0.0025;
  if (d <= 10) return 0.015 + (d - 5) * 0.001;
  return 0.025;
}

function formatEtherStake(balance, duration) {
  if (balance <= 0) return '0';
  let value = balance * etherStakeRate(duration);
  if (balance >= 1) value = Math.max(1, value);
  value = Math.min(value, balance, ETHER_MAX_SCALP_AMOUNT);
  return value >= 9.995 ? String(Math.round(value)) : value.toFixed(2);
}

function getEtherBrokerAmountInput() {
  const selectors = ['.block--bet-amount .value input', '.block--bet-amount input', '[data-qa="amount-input"]',
    '[data-test="amount-input"]', '[class*="bet-amount"] input', 'input[name="amount"]'];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (etherStakeVisible(el) && el.tagName === 'INPUT') return el;
    }
  }
  return null;
}

function writeEtherBrokerAmount(value) {
  const parsed = parseEtherMoney(value);
  if (parsed !== null && parsed > ETHER_MAX_SCALP_AMOUNT) value = ETHER_MAX_SCALP_AMOUNT;
  const broker = getEtherBrokerAmountInput();
  if (!broker || broker.disabled || broker.readOnly) return;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(broker, String(value));
  broker.dispatchEvent(new Event('input', { bubbles: true }));
  broker.dispatchEvent(new Event('change', { bubbles: true }));
  const parsedWritten = parseEtherMoney(broker.value); etherLastBrokerAmount = parsedWritten !== null ? String(parsedWritten) : String(value);
}

function setEtherStakeVisible(el, visible, text) {
  el.style.display = visible ? 'block' : 'none';
  if (text !== undefined && el.textContent !== text) el.textContent = text;
}

let etherAmountCapNotice = false;

function renderEtherAmountCap() {
  const box = document.getElementById('ether-amount-cap');
  const text = document.getElementById('ether-amount-cap-text');
  const button = document.getElementById('ether-amount-cap-apply');
  if (!box || !text || !button) return;
  const broker = getEtherBrokerAmountInput();
  const brokerValue = broker ? parseEtherMoney(broker.value) : null;
  const over = !checkEtherMaxScalpAmount().ok;
  const message = over ? 'Max scalp amount is $5,000 — capped for auto-trade.' :
    (etherAmountCapNotice ? 'Max scalp amount is $5,000.' : '');
  box.style.display = message ? 'block' : 'none';
  box.style.background = over ? '#3a1d24' : '#302817';
  box.style.borderColor = over ? '#ef4d4d' : '#e6b34d';
  box.style.color = over ? '#ff8a8a' : '#ffe7ad';
  if (text.textContent !== message) text.textContent = message;
  button.style.display = over || (brokerValue !== null && brokerValue > ETHER_MAX_SCALP_AMOUNT) ? 'inline-block' : 'none';
}

function updateEtherStake(source) {
  const amount = document.getElementById('ether-amount');
  const recommended = document.getElementById('ether-recommended');
  const warning = document.getElementById('ether-amount-warning');
  const suggestion = document.getElementById('ether-stake-suggestion');
  if (!amount || !recommended || !warning || !suggestion) return;

  const broker = getEtherBrokerAmountInput();
  if (broker) {
    const parsedBroker = parseEtherMoney(broker.value);
    const brokerValue = parsedBroker !== null ? String(parsedBroker) : '';
    if (source === 'broker' || brokerValue !== etherLastBrokerAmount) {
      etherLastBrokerAmount = brokerValue;
      if (source === 'broker' || document.activeElement !== amount) {
        amount.value = brokerValue;
        state.amount = brokerValue;
      }
    }
  }

  renderEtherAmountCap();
  const balance = readPocketOptionBalance();
  if (balance === null) {
    recommended.textContent = 'Recommended: waiting for balance...';
    setEtherStakeVisible(warning, false, '');
    suggestion.style.display = 'none';
    return;
  }

  const line = 'Recommended: ' + [3, 5, 10].map(d => d + 's = ' + formatEtherStake(balance, d)).join(' | ');
  if (recommended.textContent !== line) recommended.textContent = line;
  const duration = Number(state.duration);
  recommended.title = (Number.isFinite(duration) ? duration : 3) + 's: ' +
    formatEtherStake(balance, duration) + ' (' + Number((etherStakeRate(duration) * 100).toFixed(3)) + '% of balance)';

  const values = [parseEtherMoney(amount.value), broker ? parseEtherMoney(broker.value) : null];
  const tooHigh = values.some(v => v !== null && v <= ETHER_MAX_SCALP_AMOUNT && v > balance * 0.03 + 1e-9);
  setEtherStakeVisible(warning, tooHigh, tooHigh ? 'Amount too high for 3s scalping.' : '');

  const account = getEtherStakeAccount();
  if (lastSuggestedBalance === null || (account && etherStakeAccount && account !== etherStakeAccount)) {
    lastSuggestedBalance = balance;
  }
  if (account) etherStakeAccount = account;
  const changed = lastSuggestedBalance > 0
    ? Math.abs(balance - lastSuggestedBalance) / lastSuggestedBalance > 0.10
    : balance > 0;
  suggestion.style.display = changed ? 'block' : 'none';
  if (changed) {
    const text = document.getElementById('ether-stake-suggestion-text');
    const message = 'Balance changed (>10%). Update amount to $' + formatEtherStake(balance, duration) + '?';
    if (text.textContent !== message) text.textContent = message;
  }
}

function initEtherStake() {
  const amount = document.getElementById('ether-amount');
  if (!amount) return;
  amount.max = String(ETHER_MAX_SCALP_AMOUNT);
  if (state.amount !== undefined && state.amount !== null) {
    const initAmt = parseEtherMoney(state.amount);
    if (initAmt !== null && initAmt > ETHER_MAX_SCALP_AMOUNT) {
      state.amount = String(ETHER_MAX_SCALP_AMOUNT);
      etherAmountCapNotice = true;
      save();
    }
    amount.value = initAmt !== null ? String(Math.min(initAmt, ETHER_MAX_SCALP_AMOUNT)) : "";
  }

  const onAmount = e => {
    let value = parseEtherMoney(e.target.value);
    if (value !== null && value > ETHER_MAX_SCALP_AMOUNT) {
      value = ETHER_MAX_SCALP_AMOUNT;
      e.target.value = String(value);
      etherAmountCapNotice = true;
    } else if (e.type === 'input' || value !== ETHER_MAX_SCALP_AMOUNT) {
      etherAmountCapNotice = false;
    }
    state.amount = e.target.value;
    if (e.target.value.trim() !== '' && value !== null && Number.isFinite(value) && value > 0) writeEtherBrokerAmount(value);
    save();
    updateEtherStake();
  };
  amount.addEventListener('input', onAmount);
  amount.addEventListener('change', onAmount);

  const resolveSuggestion = apply => {
    const balance = readPocketOptionBalance();
    if (balance === null) { updateEtherStake(); return; }
    if (apply) {
      const value = formatEtherStake(balance, state.duration);
      amount.value = value;
      state.amount = value;
      writeEtherBrokerAmount(value);
    }
    lastSuggestedBalance = balance;
    state.lastSuggestedBalance = balance;
    save();
    updateEtherStake();
  };
  document.getElementById('ether-amount-cap-apply').onclick = () => {
    amount.value = String(ETHER_MAX_SCALP_AMOUNT);
    state.amount = amount.value;
    etherAmountCapNotice = true;
    writeEtherBrokerAmount(ETHER_MAX_SCALP_AMOUNT);
    save();
    updateEtherStake();
  };
  document.getElementById('ether-stake-apply').onclick = () => resolveSuggestion(true);
  document.getElementById('ether-stake-dismiss').onclick = () => resolveSuggestion(false);
  updateEtherStake();
}

for (const type of ['input', 'change']) {
  document.addEventListener(type, e => {
    const broker = getEtherBrokerAmountInput();
    if (broker && e.target === broker) {
      const brokerAmount = parseEtherMoney(broker.value);
      if (brokerAmount !== ETHER_MAX_SCALP_AMOUNT) etherAmountCapNotice = false;
      updateEtherStake('broker');
      save();
    }
  });
}

// ---- Ether 3.5.8: Service Worker status indicator + Wake/Refresh button ----
const ETHER_SW_PING_TIMEOUT = 2000;
const ETHER_SW_HEARTBEAT_MS = 25000;
const ETHER_SW_TIPS = {
  checking: 'Service Worker: Checking...',
  active: 'Service Worker: Active (click to wake/refresh, Shift+click to force reload)',
  bad: 'Service Worker: Inactive / unresponsive - click ↻ to reload the service worker',
  reloading: 'Service Worker: Reloading...',
  invalidated: 'Extension reloaded — click ↻ to refresh tab'
};
const etherSw = { status: 'checking', seq: 0, pending: new Map(), busy: false, autoReloaded: false, heartbeat: null, started: false };

function setEtherSwStatus(status, tip) {
  etherSw.status = status;
  const btn = document.getElementById('ether-sw-refresh');
  if (!btn) return;
  const colors = { checking: '#f59e0b', reloading: '#f59e0b', active: '#22c55e', bad: '#ef4444', invalidated: '#ef4444' };
  const color = colors[status] || '#f59e0b';
  btn.dataset.swState = status;
  btn.style.borderColor = status === 'active' ? '#2f6f4e' : (status === 'bad' || status === 'invalidated') ? '#7f2d2d' : '#8a6a1f';
  const dot = btn.querySelector('.ether-sw-dot');
  if (dot) { dot.style.color = color; dot.style.textShadow = '0 0 6px ' + color; }
  const text = tip || ETHER_SW_TIPS[status] || '';
  btn.title = text;
  btn.setAttribute('aria-label', text);
  btn.classList.toggle('ether-sw-busy', status === 'checking' || status === 'reloading');
}

function etherSwRequest(type, timeoutMs) {
  return new Promise(resolve => {
    const id = 'ether-sw-' + (++etherSw.seq) + '-' + Date.now();
    const timer = setTimeout(() => {
      etherSw.pending.delete(id);
      resolve({ ok: false, timeout: true });
    }, timeoutMs || ETHER_SW_PING_TIMEOUT);
    etherSw.pending.set(id, { resolve, timer });
    try {
      window.postMessage({ source: 'ether-main', type, id }, window.location.origin);
    } catch (e) {
      clearTimeout(timer);
      etherSw.pending.delete(id);
      resolve({ ok: false, error: String(e && e.message || e) });
    }
  });
}

window.addEventListener('message', event => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const data = event.data;
  if (!data || data.source !== 'ether-bridge' || data.type !== 'ether-sw-pong' || typeof data.id !== 'string') return;
  const entry = etherSw.pending.get(data.id);
  if (!entry) return;
  clearTimeout(entry.timer);
  etherSw.pending.delete(data.id);
  entry.resolve(data);
});

function etherSwIsInvalidated(res) {
  return !!(res && (res.invalidated || /Extension context invalidated|context invalidated/i.test(String(res.error || ''))));
}

async function pingEtherServiceWorker(options) {
  const opts = options || {};
  if (etherSw.busy) return null;
  if (etherSw.status === 'invalidated') return null;
  etherSw.busy = true;
  setEtherSwStatus('checking', opts.manual ? 'Service Worker: Waking...' : undefined);
  try {
    const res = await etherSwRequest('ether-sw-ping', ETHER_SW_PING_TIMEOUT);
    if (res && res.ok) {
      etherSw.autoReloaded = false;
      setEtherSwStatus('active', opts.manual ? 'SW active' + (res.version ? ' (v' + res.version + ')' : '') : undefined);
      if (opts.manual) setTimeout(() => { if (etherSw.status === 'active') setEtherSwStatus('active'); }, 2500);
      return res;
    }
    if (etherSwIsInvalidated(res)) {
      setEtherSwStatus('invalidated');
      console.warn('[Ether] Service worker context invalidated - click ↻ to refresh tab');
      return res;
    }
    setEtherSwStatus('bad', res && res.timeout ? 'Service Worker: No response in 2s (hung)' : undefined);
    console.warn('[Ether] Service worker ping failed:', res && (res.timeout ? 'timeout' : res.error));
    if (res && res.timeout && !etherSw.autoReloaded && opts.autoReload !== false) {
      etherSw.autoReloaded = true;
      etherSw.busy = false;
      await reloadEtherServiceWorker('auto');
    }
    return res;
  } finally {
    etherSw.busy = false;
  }
}

async function reloadEtherServiceWorker(reason) {
  if (etherSw.status === 'invalidated') return null;
  etherSw.busy = true;
  setEtherSwStatus('reloading', 'Service Worker: Reloading (' + (reason || 'manual') + ')...');
  try {
    const res = await etherSwRequest('ether-sw-reload', ETHER_SW_PING_TIMEOUT);
    if (etherSwIsInvalidated(res)) {
      setEtherSwStatus('invalidated');
      return res;
    }
    // Give the service worker time to restart, then confirm with a ping.
    await new Promise(r => setTimeout(r, 1500));
    etherSw.busy = false;
    const pong = await pingEtherServiceWorker({ autoReload: false });
    if (etherSw.status === 'bad') setEtherSwStatus('bad', 'SW hung — click ↻ again to reload');
    return pong || res;
  } finally {
    etherSw.busy = false;
  }
}

function onEtherSwRefreshClick(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (etherSw.status === 'invalidated') {
    // Only reload the trading tab on an explicit user click.
    window.location.reload();
    return;
  }
  if (etherSw.busy) return;
  const forceReload = !!(event && event.shiftKey) || etherSw.status === 'bad';
  if (forceReload) reloadEtherServiceWorker(event && event.shiftKey ? 'shift-click' : 'unresponsive');
  else pingEtherServiceWorker({ manual: true });
}

function etherSwHeartbeatTick() {
  if (!state.auto) return;
  if (etherSw.status === 'invalidated' || etherSw.busy) return;
  // Heartbeat only observes; it never reloads the extension by itself.
  pingEtherServiceWorker({ autoReload: false });
}

function initEtherSwIndicator() {
  const btn = document.getElementById('ether-sw-refresh');
  if (!btn || btn.dataset.swBound === '1') return;
  btn.dataset.swBound = '1';
  if (!document.getElementById('ether-sw-style')) {
    const style = document.createElement('style');
    style.id = 'ether-sw-style';
    style.textContent = '#ether-sw-refresh{display:inline-flex;align-items:center;gap:3px;height:18px;padding:0 6px;border:1px solid #3a455c;border-radius:999px;background:linear-gradient(180deg,#111a2e,#0d1424);color:#c9b77f;font-size:10px;line-height:1;cursor:pointer;transition:box-shadow .2s,border-color .2s,transform .1s}#ether-sw-refresh:hover{border-color:#e6b34d !important;box-shadow:0 0 8px rgba(230,179,77,.5)}#ether-sw-refresh:active{transform:scale(.94)}#ether-sw-refresh .ether-sw-dot{font-size:9px;transition:color .2s}#ether-sw-refresh .ether-sw-icon{display:inline-block;font-size:12px;font-weight:bold}#ether-sw-refresh.ether-sw-busy .ether-sw-icon{animation:ether-sw-spin .7s linear infinite}@keyframes ether-sw-spin{to{transform:rotate(360deg)}}';
    (document.head || document.documentElement).appendChild(style);
  }
  // Never let a press on the refresh button start a card drag.
  btn.addEventListener('mousedown', e => { e.stopPropagation(); });
  btn.addEventListener('click', onEtherSwRefreshClick);
  setEtherSwStatus('checking');
  if (!etherSw.started) {
    etherSw.started = true;
    setTimeout(() => pingEtherServiceWorker({ autoReload: true }), 1000);
    etherSw.heartbeat = setInterval(etherSwHeartbeatTick, ETHER_SW_HEARTBEAT_MS);
  }
}
// ---- end Service Worker indicator ----

function createCard() {
  if (document.getElementById('ether-card') || !document.body) return;
  const card = document.createElement('div');
  card.id = 'ether-card';
  card.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99999;width:260px;background:#070b12;border:1px solid #e6b34d;border-radius:12px;padding:14px;font-family:sans-serif;color:#E8EDF7;box-shadow:0 4px 20px rgba(0,0,0,0.6);cursor:default';
  card.innerHTML = '<div id="ether-drag" style="display:flex;justify-content:space-between;align-items:center;cursor:move;user-select:none"><b style="color:#e6b34d">ETHER 3.5.9</b><span style="display:flex;align-items:center;gap:6px"><button type="button" id="ether-sw-refresh" data-sw-state="checking" title="Service Worker: Checking..." aria-label="Service Worker: Checking..." style="display:inline-flex;align-items:center;gap:3px;height:18px;padding:0 6px;border:1px solid #8a6a1f;border-radius:999px;background:#0d1424;color:#c9b77f;font-size:10px;line-height:1;cursor:pointer"><span class="ether-sw-dot" style="color:#f59e0b;font-size:9px">●</span><span class="ether-sw-icon" style="font-size:12px;font-weight:bold">↻</span></button><span id="ether-mode" style="font-size:11px;color:#2fbf71">DEMO</span></span></div><div id="ether-signal" style="font-size:22px;font-weight:bold;margin:8px 0">WAIT</div><div id="ether-status" style="font-size:12px;color:#8a93a6">Idle</div><div id="ether-recent" style="font-size:12px;margin-top:6px">Recent: --</div><button id="ether-auto" style="width:100%;margin-top:10px;padding:8px;border:none;border-radius:8px;background:#e6b34d;color:#070b12;font-weight:bold;cursor:pointer">Auto: OFF</button><select id="ether-dur" style="width:100%;margin-top:8px;padding:6px;border-radius:6px;background:#0d1424;color:#E8EDF7;border:1px solid #e6b34d"><option value="3">3s</option><option value="5">5s</option><option value="10">10s</option><option value="30">30s</option><option value="300">5min</option></select><div id="ether-timer-row" style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:4px;font-size:11px;line-height:1.4"><span id="ether-timer-status" style="color:#8a93a6">PO Timer: waiting...</span><button type="button" id="ether-timer-sync" title="Sync timer" style="display:none;padding:2px 7px;border:1px solid #f0a04b;border-radius:5px;background:#0d1424;color:#f0a04b;font-size:11px;cursor:pointer">Sync</button></div><label for="ether-amount" style="display:block;margin-top:8px;font-size:11px;color:#8a93a6">Amount ($)</label><input id="ether-amount" type="number" min="1" max="5000" step="0.01" inputmode="decimal" placeholder="Trade amount" style="box-sizing:border-box;width:100%;margin-top:3px;padding:6px;border-radius:6px;background:#0d1424;color:#E8EDF7;border:1px solid #e6b34d"><div id="ether-recommended" style="margin-top:5px;font-size:11px;line-height:1.4;color:#c9b77f;overflow-wrap:anywhere">Recommended: waiting for balance...</div><div id="ether-amount-cap" role="alert" style="display:none;margin-top:5px;padding:6px;border-radius:5px;background:#3a1d24;border:1px solid #ef4d4d;color:#ffd6d6;font-size:11px;font-weight:bold"><span id="ether-amount-cap-text"></span> <button type="button" id="ether-amount-cap-apply" style="display:none;margin-left:4px;padding:2px 6px;border:1px solid #ef4d4d;border-radius:5px;background:#0d1424;color:#ffd6d6;font-size:11px;cursor:pointer">Cap $5000</button></div><div id="ether-amount-warning" role="alert" style="display:none;margin-top:5px;padding:6px;border-radius:5px;background:#3a1d24;border:1px solid #ef4d4d;color:#ffd6d6;font-size:11px;font-weight:bold"></div><div id="ether-stake-suggestion" style="display:none;margin-top:5px;padding:6px;border-radius:5px;background:#0d1424;border:1px solid #263044;color:#c9d2e3;font-size:11px;line-height:1.4"><span id="ether-stake-suggestion-text"></span><div><button type="button" id="ether-stake-apply" style="margin-top:5px;margin-right:5px;padding:3px 8px;border:1px solid #526078;border-radius:5px;background:#0d1424;color:#E8EDF7;cursor:pointer;font-size:11px">Apply</button><button type="button" id="ether-stake-dismiss" style="margin-top:5px;margin-right:5px;padding:3px 8px;border:1px solid #526078;border-radius:5px;background:#0d1424;color:#E8EDF7;cursor:pointer;font-size:11px">Dismiss</button></div></div><select id="ether-zone" style="width:100%;margin-top:6px;padding:6px;border-radius:6px;background:#0d1424;color:#E8EDF7;border:1px solid #e6b34d;font-size:12px"><option value="">-- Select Target Zone --</option><option value="europe">Europe / Berlin</option><option value="Europe TRY">Europe TRY</option><option value="us">US / New York</option><option value="asia">Asia / Manila</option><option value="manila">Manila (PH)</option><option value="tokyo">Asia / Tokyo</option><option value="oceania">Oceania / Sydney</option></select><div id="ether-location-stats" style="margin-top:5px;font-size:11px;line-height:1.4;color:#c9d2e3"></div><div style="display:flex;gap:6px;margin-top:5px"><button type="button" id="ether-auto-switch" style="flex:1;padding:4px 6px;border:1px solid #263044;border-radius:6px;background:#0d1424;color:#2fbf71;font-size:11px;cursor:pointer">Auto-Switch: ON</button><button type="button" id="ether-location-manual" style="flex:1;padding:4px 6px;border:1px solid #263044;border-radius:6px;background:#0d1424;color:#E8EDF7;font-size:11px;cursor:pointer">Switch location</button></div><div id="ether-location-manual-picker"></div><div id="ether-qc-row" style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:7px;font-size:11px"><span id="ether-qc-status" style="padding:3px 7px;border:1px solid #2fbf71;border-radius:12px;color:#2fbf71;font-weight:bold">QC: ALLOW</span><button type="button" id="ether-qc-open" style="padding:4px 8px;border:1px solid #e6b34d;border-radius:6px;background:#0d1424;color:#E8EDF7;font-size:11px;cursor:pointer">QC Report</button></div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;font-size:11px"><span id="ether-session"></span><button id="ether-override" style="padding:3px 8px;border:1px solid #e6b34d;border-radius:5px;background:#0d1424;color:#E8EDF7;cursor:pointer">Override</button></div><div id="ether-timezone" style="margin-top:8px;padding-top:7px;border-top:1px solid #263044;font-size:11px;line-height:1.4;color:#c9b77f;overflow-wrap:anywhere"></div>';
  document.body.appendChild(card);

  if (typeof window.initEtherDrag === 'function') window.initEtherDrag();

  const zoneSelect = document.getElementById('ether-zone');
  // This handler is the single handler for the card's zone selector.
  zoneSelect.dataset.etherLocationBound = '1';
  zoneSelect.onchange = () => {
    const selected = zoneSelect.value;
    const key = selected === 'asia' ? 'manila' : normalizeEtherZone(selected);
    if (!key || !Object.prototype.hasOwnProperty.call(SESSIONS, key)) {
      updateEtherTimezone();
      return;
    }

    const previousLocation = typeof getEtherTradingLocation === 'function' ? getEtherTradingLocation() : null;
    // Persist before applying other modules' location settings.
    saveEtherTargetZone(key, selected);
    try {
      if (typeof switchEtherLocation === 'function') {
        switchEtherLocation(key, previousLocation);
      } else {
        setTargetCountry(key);
        const profileKey = Object.keys(COUNTRY_PROFILES).find(k => COUNTRY_PROFILES[k].timezone === SESSIONS[key].timezone);
        if (profileKey) setCountryProfile(profileKey);
      }
  
      if (selected === 'Europe TRY') setCountryProfile('europe_try');
  
      // Tokyo has no separate country profile; remove any previous profile's lock.
      if (!Object.keys(COUNTRY_PROFILES).some(k => COUNTRY_PROFILES[k].timezone === SESSIONS[key].timezone)) {
        clearCountryProfile();
      }
    } finally {
      saveEtherTargetZone(key, selected);
      notifyPocketOptionTz('session');
      syncControls();
    }
  };

  document.getElementById('ether-override').onclick = () => { toggleSessionOverride(); syncControls(); updateEtherTimezone(); };
  document.getElementById('ether-auto-switch').onclick = () => {
    if (typeof setEtherAutoSwitchEnabled === 'function') {
      setEtherAutoSwitchEnabled(!loadEtherLocationStore().autoSwitchEnabled);
    }
  };
  document.getElementById('ether-location-manual').onclick = () => {
    if (typeof toggleEtherLocationPicker === 'function') {
      toggleEtherLocationPicker(document.getElementById('ether-location-manual-picker'));
    }
  };
  document.getElementById('ether-auto').onclick = () => {
    if (!state.auto && typeof checkEtherLocationStop === 'function') {
      const stop = checkEtherLocationStop();
      if (stop.daily) {
        setEtherLocationStatus('Daily stop');
        syncControls();
        return;
      }
    }
    state.auto = !state.auto;
    if (state.auto && state.paused) { state.paused = false; state.streak = 0; }
    save();
    syncControls();
  };
  syncControls();
  initEtherStake();
  initEtherTimerSync();
  document.getElementById('ether-qc-open').onclick = () => {
    if (window.EtherQC) window.EtherQC.togglePanel();
  };
  if (window.EtherQC) window.EtherQC.tick();
  initEtherSwIndicator();
}

let audioUnlocked = false;
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume().catch(() => {});
  } catch (e) {}
}
document.addEventListener('click', unlockAudio, { once: true });
document.addEventListener('keydown', unlockAudio, { once: true });

function playAlert() {
  if (!audioUnlocked) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 880; osc.type = 'sine';
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start(); osc.stop(ctx.currentTime + 0.3);
  } catch(e) {}
}
function setSignal(action, reason, conf) {
  const el = document.getElementById('ether-signal'); if (!el) return;
  const locationStatus = document.getElementById('ether-status');
  if (locationStatus) delete locationStatus.dataset.etherLocationStatus;
  el.textContent = action;
  el.style.color = action === 'BUY' ? '#2fbf71' : action === 'SELL' ? '#ef4d4d' : '#8a93a6';
  document.getElementById('ether-status').textContent = reason || '';
  updateEtherTimezone();
  if (conf) document.getElementById('ether-recent').textContent = 'Conf: ' + conf + '%';
  if ((action === 'BUY' || action === 'SELL') && conf >= 70) playAlert();
}
function pushTick(price) {
  state.ticks.push({ price, t: Date.now() });
  if (state.ticks.length > 60) state.ticks.shift();
}

function marketElements(selectors) {
  const result = [];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (el.closest('#ether-card') || result.includes(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || getComputedStyle(el).visibility === 'hidden') continue;
      result.push(el);
    }
  }
  return result;
}

// Passively read market quotes when Pocket Option draws its chart on a canvas.
const etherQuotes = new Map();
let etherStreamPair = '';
let etherLastDomPair = '';

function normalizeEtherPair(pair) {
  return String(pair || '').replace(/[+-]?\s*\d+(?:[.,]\d+)?\s*%/g, '').toUpperCase().replace(/[^A-Z0-9#]/g, '');
}

(() => {
  if (typeof window.WebSocket !== 'function') return;
  const OriginalWebSocket = window.WebSocket;
  const originalSend = OriginalWebSocket.prototype.send;
  const marketEvents = new Set(['updateStream', 'updateHistoryNew', 'updateHistoryNewFast', 'updateHistory', 'loadHistoryPeriodFast']);

  function ingest(event, data) {
    if (event === 'updateStream' && Array.isArray(data)) {
      for (const item of data) {
        if (!Array.isArray(item) || typeof item[0] !== 'string') continue;
        const price = Number(item[2]);
        if (Number.isFinite(price) && price > 0) {
          etherQuotes.set(normalizeEtherPair(item[0]), { price, t: Date.now() });
        }
      }
    } else if (marketEvents.has(event) && data && typeof data === 'object' && !Array.isArray(data) && typeof data.asset === 'string') {
      etherStreamPair = data.asset;
    }
  }

  class EtherWebSocket extends OriginalWebSocket {
    constructor(...args) {
      super(...args);
      let pendingEvent = null;
      let chain = Promise.resolve();
      this.addEventListener('message', e => {
        const raw = e.data;
        chain = chain.then(async () => {
          if (typeof raw === 'string') {
            if (raw.startsWith('451-')) {
              const event = JSON.parse(raw.slice(4));
              pendingEvent = Array.isArray(event) ? event[0] : null;
              return;
            }
            if (raw.startsWith('42[')) {
              const event = JSON.parse(raw.slice(2));
              if (Array.isArray(event) && marketEvents.has(event[0])) ingest(event[0], event[1]);
              return;
            }
          }
          if (pendingEvent) {
            const event = pendingEvent;
            pendingEvent = null;
            if (!marketEvents.has(event)) return;
            let text;
            if (typeof raw === 'string') text = raw;
            else if (raw instanceof ArrayBuffer) text = new TextDecoder().decode(raw);
            else if (ArrayBuffer.isView(raw)) text = new TextDecoder().decode(raw);
            else if (typeof Blob !== 'undefined' && raw instanceof Blob) text = await raw.text();
            if (text) ingest(event, JSON.parse(text));
          }
        }).catch(() => {});
      });
    }
  }
  window.WebSocket = EtherWebSocket;

  OriginalWebSocket.prototype.send = function(data) {
    try {
      if (typeof data === 'string' && data.startsWith('42["changeSymbol"')) {
        const event = JSON.parse(data.slice(2));
        if (event[1] && typeof event[1].asset === 'string') etherStreamPair = event[1].asset;
      }
    } catch(e) {}
    return originalSend.apply(this, arguments);
  };
})();

function readDomPrice(selectors) {
  const elements = marketElements(selectors);
  for (const el of elements) {
    const text = (el.textContent || '').trim();
    if (!text || text.includes('%')) continue;
    const matches = text.match(/\d+(?:[.,]\d+)*/g);
    if (!matches || matches.length !== 1) continue;
    let numeric = matches[0];
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(numeric)) numeric = numeric.replace(/,/g, '');
    else if (/^\d+,\d+$/.test(numeric)) numeric = numeric.replace(',', '.');
    const v = Number(numeric);
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

function parsePayout(text) {
  text = String(text || '').trim();
  const percentages = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)];
  let value = null;
  if (percentages.length) {
    const values = [...new Set(percentages.map(m => Number(m[1].replace(',', '.'))))];
    if (values.length !== 1) return null;
    value = values[0];
  } else {
    const plain = text.match(/^\+?\s*(\d+(?:[.,]\d+)?)$/);
    if (plain) value = Number(plain[1].replace(',', '.'));
  }
  return value !== null && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

function readPayout() {
  const elements = marketElements(['.payout__value', '[data-qa="profit-percent"]', '[data-qa="payout"]', '.profit-block .value', '.payout-value', '[class*="payout"]']);
  for (const el of elements) {
    const text = el.textContent || '';
    if (/bonus/i.test(text)) continue;
    // Prefer the most specific payout element inside a container.
    const children = [...el.querySelectorAll('[class*="payout"], [data-qa="payout"], [data-qa="profit-percent"]')];
    for (const child of children.reverse()) {
      const r = child.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || getComputedStyle(child).visibility === 'hidden') continue;
      const childText = child.textContent || '';
      if (/bonus/i.test(childText)) continue;
      const v = parsePayout(childText);
      if (v !== null) return v;
    }
    const v = parsePayout(text);
    if (v !== null) return v;
  }
  // Pocket Option also displays the payout beside a text label.
  for (const el of marketElements(['div', 'span'])) {
    if (el.children.length > 3) continue;
    const ownText = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim();
    if (!/^payout\s*:?$/i.test(ownText)) continue;
    const own = parsePayout(el.textContent);
    if (own !== null) return own;
    if (el.parentElement) {
      const parentText = el.parentElement.textContent || '';
      if (parentText.length < 100 && !/bonus/i.test(parentText)) {
        const v = parsePayout(parentText);
        if (v !== null) return v;
      }
    }
  }
  return 0;
}

function readDomPair() {
  const el = marketElements(['.pair-number-wrap', '.current-symbol', '[class*="asset-select"]', '.pair-name', '[data-test="asset"]'])[0];
  return el ? el.textContent.replace(/[+-]?\s*\d+(?:[.,]\d+)?\s*%/g, '').replace(/\s+/g, ' ').trim() : '';
}

function readPair() {
  const dom = readDomPair();
  if (dom && dom !== etherLastDomPair) {
    etherLastDomPair = dom;
    // A visible pair change takes precedence until the next stream selection.
    if (etherStreamPair && normalizeEtherPair(dom) !== normalizeEtherPair(etherStreamPair)) etherStreamPair = dom;
  }
  return etherStreamPair || dom;
}

function readPrice() {
  const pair = normalizeEtherPair(readPair());
  const quote = pair ? etherQuotes.get(pair) : null;
  if (quote && Date.now() - quote.t <= 5000) return quote.price;
  return readDomPrice(['.value___UPL-L', '.value--current', '.current-price', '[data-qa="current-price"]', '[data-test="price"]', '[class*="price"]']);
}

setInterval(() => {
  try {
  createCard();
  if (!document.getElementById('ether-card')) return;
  updateEtherTimezone();
  try {
    updateEtherTimerSync();
    if (typeof etherTimerInitialSyncPending !== 'undefined' && etherTimerInitialSyncPending) autoSyncEtherTimer();
  } catch (e) { console.warn('Ether timer sync:', e); }
  try { updateEtherStake(); } catch (e) { console.warn('Ether stake calculator:', e); }
  syncControls();
  const price = readPrice();
  const pair = readPair();
  if (pair && state.pair && normalizeEtherPair(pair) !== normalizeEtherPair(state.pair)) state.ticks = [];
  if (price) pushTick(price);
  state.payout = readPayout();
  if (pair) state.pair = pair;
  const modeEl = document.querySelector('[class*="account-type"], .account-label'); 
  if (modeEl) state.mode = /demo/i.test(modeEl.textContent) ? 'demo' : 'live';
  document.getElementById('ether-mode').textContent = state.mode.toUpperCase();
  document.getElementById('ether-mode').style.color = state.mode === 'demo' ? '#2fbf71' : '#ef4d4d';
  settleEtherTrades();
  if (window.EtherQC) {
    try { window.EtherQC.tick(); } catch (e) { console.warn('Ether QC:', e); }
  }
  updateEtherFeatureDisplay();
  const status = document.getElementById('ether-status');
  if (state.paused) { status.textContent = 'Paused: 3 losses. Toggle Auto off and on to resume.'; return; }
  if (!state.auto) return;
  if (typeof checkEtherLocationStop === 'function') {
    const locationStop = checkEtherLocationStop();
    if (!locationStop.allowed) {
      setSignal('WAIT', locationStop.daily ? 'Daily stop' : 'Zone paused');
      document.getElementById('ether-status').dataset.etherLocationStatus = '1';
      if (typeof renderEtherLocationStop === 'function') renderEtherLocationStop();
      return;
    }
  }
  const amountCap = checkEtherMaxScalpAmount();
  if (!amountCap.ok) { setSignal('WAIT', amountCap.reason); return; }
  if (window.EtherQC && typeof window.EtherQC.evaluatePreTradeQC === 'function') {
    const qc = window.EtherQC.evaluatePreTradeQC(state.pair || pair, typeof getEtherTradingLocation === 'function' ? getEtherTradingLocation() : null);
    if (!qc.allowed) { setSignal('WAIT', qc.reason); return; }
  }
  if (!price) { setSignal('WAIT', 'Price not readable'); return; }
  if (state.ticks.length < 12) { setSignal('WAIT', 'Collecting prices: ' + state.ticks.length + '/12'); return; }
  if (isEtherPairCooling(state.pair)) { setSignal('WAIT', 'Cooling down (' + state.pair + ')'); return; }
  if (tradeInFlight || Date.now() < state.cooldownUntil) return;

  const session = checkLocationLock();
  if (!session.allowed) { setSignal('WAIT', session.message); return; }
  const country = checkCountryProfileLock();
  if (!country.ok) { setSignal('WAIT', country.reason); return; }

  const payoutCheck = checkPayoutStop(state.payout);
  if (!payoutCheck.allowed) {
    setSignal('WAIT', state.payout ? 'Payout ' + state.payout + '% below ' + PAYOUT_STOP_CONFIG.minPayout + '%' : 'Payout not readable');
    return;
  }
  let signal;
  try { signal = signalEngine(state.ticks, state.payout, state.duration); } catch (e) { console.error('Ether signal engine:', e); status.textContent = 'Engine error: ' + e.message; return; }
  if (!signal || signal.action === 'WAIT') { setSignal('WAIT', signal && signal.reason); return; }
  if (signal.action !== 'BUY' && signal.action !== 'SELL') return;
  setSignal(signal.action, signal.reason, signal.confidence ?? signal.conf);
  state.lastSignal = signal;

  const trade = {
    id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
    action: signal.action, price, pair: state.pair, duration: state.duration, payout: state.payout, mode: state.mode, time: Date.now(),
    location: typeof getEtherTradingLocation === 'function' ? (getEtherTradingLocation() || 'unassigned') : undefined,
    stake: (() => {
      const brokerAmount = getEtherBrokerAmountInput();
      return parseEtherMoney(brokerAmount ? brokerAmount.value : state.amount);
    })()
  };
  tradeInFlight = true;
  Promise.resolve().then(async () => {
    if (typeof autoSyncEtherTimer === 'function' && isEtherTimerAutoSync()) {
      updateEtherTimerSync();
      const broker = readEtherBrokerExpiry();
      if (etherTimerPush || (broker !== null && broker !== Number(state.duration))) {
        await autoSyncEtherTimer();
      }
    }
    const confirmation = confirmEtherTrade(signal, trade);
    if (!confirmation.ok) return { ok: false, blocked: true, reason: confirmation.reason };
    trade.price = confirmation.price;
    trade.payout = confirmation.payout;
    const cooldown = getAdaptiveCooldown(state.ticks);
    trade.cooldownMs = cooldown.ms;
    state.cooldownMs = cooldown.ms;
    state.cooldownUntil = Date.now() + cooldown.ms;
    save();
    return clickPath(signal.action, () => confirmEtherTrade(signal, trade));
  }).then(result => {
    if (result && result.ok) {
      state.trades.push(trade);
      if (state.trades.length > 200) state.trades.shift();
      memoryBag.add(trade);
      trackEtherTrade(trade);
      journalEtherTrade(trade);
      status.textContent = signal.action + ' click sent';
      save();
    } else if (result && result.blocked) {
      setSignal('WAIT', result.reason);
    } else {
      status.textContent = 'Click failed: ' + ((result && result.reason) || 'unknown error');
    }
  }).catch(e => {
    console.error('Ether click:', e);
    status.textContent = 'Click failed: ' + e.message;
  }).finally(() => { tradeInFlight = false; });
  } catch (e) {
    console.error('Ether loop error:', e);
    const status = document.getElementById('ether-status');
    if (status) status.textContent = 'Ether error: ' + e.message;
  }
}, 1000);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', createCard, { once: true });
} else {
  createCard();
}

window.addEventListener('message', (e) => {
  if (e.source !== window) return;
  const msg = e.data;
  if (msg && msg.type === 'tradeResult') {
    handleEtherReportedResult(msg);
    if (msg.win) { state.wins++; state.streak = Math.max(0, state.streak) + 1; } 
    else { state.losses++; state.streak = Math.min(0, state.streak) - 1; }
    if (state.streak <= -3 && typeof recordEtherLocationResult !== 'function') { state.paused = true; const status = document.getElementById('ether-status'); if (status) status.textContent = 'Paused: 3 losses'; }
    save();
  }
});
