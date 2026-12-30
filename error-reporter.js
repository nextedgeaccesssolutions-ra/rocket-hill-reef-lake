(() => {
  'use strict';
  if (window.EtherErrorReporter) return;

  const KEY = 'ether_error_batch';
  const MAX = 50;
  let queue = [];
  let busy = false;
  let recording = false;
  let pending = null;

  function clean(value) {
    let text;
    try {
      if (value instanceof Error) text = value.name + ': ' + value.message + (value.stack ? '\n' + value.stack : '');
      else if (typeof value === 'string') text = value;
      else text = JSON.stringify(value);
    } catch (e) {
      text = String(value);
    }
    return String(text ?? '')
      .replace(/https?:\/\/[^\s"'<>]+/gi, url => url.split(/[?#]/)[0])
      .replace(/\b(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[redacted]')
      .replace(/\b(token|password|passwd|secret|session|ssid|authorization|cookie|api[_-]?key)\b\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[redacted]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
      .slice(0, 1500);
  }

  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (Array.isArray(saved)) queue = saved.filter(e => e && typeof e.message === 'string').slice(-MAX);
  } catch (e) {}

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(queue)); } catch (e) {}
  }

  function record(kind, message, source = '') {
    if (recording) return;
    recording = true;
    try {
      const msg = clean(message);
      const src = clean(source).slice(0, 300);
      const key = kind + '|' + msg + '|' + src;
      const now = Date.now();
      const existing = queue.find(e => e.key === key);
      if (existing) {
        existing.count = (existing.count || 1) + 1;
        existing.lastSeen = now;
      } else {
        queue.push({ key, kind, message: msg, source: src, count: 1, firstSeen: now, lastSeen: now });
        if (queue.length > MAX) queue.shift();
      }
      persist();
    } catch (e) {
      // Never let error reporting create another error.
    } finally {
      recording = false;
    }
  }

  window.addEventListener('error', e => {
    record('error', e.error || e.message || 'Unknown error', (e.filename || '') + (e.lineno ? ':' + e.lineno : ''));
  });
  window.addEventListener('unhandledrejection', e => {
    record('unhandledrejection', e.reason || 'Unhandled promise rejection');
  });
  const originalError = console.error;
  console.error = function (...args) {
    try { record('console.error', args.map(clean).join(' ')); } catch (e) {}
    return originalError.apply(this, args);
  };

  function getBatch() {
    const errors = queue.slice(0, 20).map(({ key, ...entry }) => ({ ...entry }));
    const text = 'Ether trading extension error report\n\n' + errors.map((e, i) =>
      (i + 1) + '. [' + e.kind + '] ' + e.message +
      (e.source ? '\nSource: ' + e.source : '') +
      '\nCount: ' + e.count + '; last seen: ' + new Date(e.lastSeen).toISOString()
    ).join('\n\n');
    return { errors, text, createdAt: Date.now() };
  }

  function flush() {
    if (busy || !queue.length) return Promise.resolve({ ok: false, reason: busy ? 'busy' : 'empty' });
    busy = true;
    const snapshot = queue.slice(0, 20).map(e => ({ entry: e, count: e.count }));
    const batch = getBatch();
    return new Promise(resolve => {
      const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      let timer;
      const finish = result => {
        if (!pending || pending.id !== id) return;
        clearTimeout(timer);
        pending = null;
        busy = false;
        if (result && result.ok) {
          for (const item of snapshot) {
            const index = queue.indexOf(item.entry);
            if (index < 0) continue;
            if (item.entry.count > item.count) item.entry.count -= item.count;
            else queue.splice(index, 1);
          }
          persist();
        }
        resolve(result || { ok: false, reason: 'No response' });
      };
      pending = { id, finish };
      timer = setTimeout(() => finish({ ok: false, reason: 'Timed out' }), 15000);
      try {
        window.postMessage({ type: 'ether-feature-request', id, kind: 'errors', payload: batch }, window.location.origin);
      } catch (e) {
        finish({ ok: false, reason: e.message });
      }
    });
  }

  window.addEventListener('message', e => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const msg = e.data;
    if (msg && msg.type === 'ether-feature-result' && pending && msg.id === pending.id) pending.finish(msg.result);
  });

  window.EtherErrorReporter = { getBatch, flush, record };
  setInterval(() => { flush(); }, 30000);
})();
