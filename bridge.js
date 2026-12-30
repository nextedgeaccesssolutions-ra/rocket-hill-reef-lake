(() => {
  if (window.__etherBridge) return;
  window.__etherBridge = true;
  window.addEventListener("message", (e) => {
    if (e.source !== window) return;
    if (e.origin !== window.location.origin) return;
    const data = e.data;
    if (data && data.type === "aurea-press") {
      if ((data.side !== "BUY" && data.side !== "SELL") || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
      const reply = result => {
        window.postMessage({
          type: "ether-click-result",
          id: data.id,
          ok: !!(result && result.ok),
          reason: result && result.reason,
          fallback: !!(result && result.fallback)
        }, window.location.origin);
      };
      try {
        chrome.runtime.sendMessage({ type: "click", x: data.x, y: data.y, side: data.side }, response => {
          if (chrome.runtime.lastError) {
            reply({ ok: false, reason: chrome.runtime.lastError.message, fallback: false });
            return;
          }
          reply(response || { ok: false, reason: "No response from background" });
        });
      } catch (err) {
        reply({ ok: false, reason: err.message, fallback: true });
      }
    }
  });

  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const data = e.data;
    if (!data || (data.type !== "ether-qc-save" && data.type !== "save-qc-report") || typeof data.id !== "string") return;
    const reply = result => window.postMessage({ type: "ether-qc-save-result", id: data.id, result }, window.location.origin);
    if (typeof data.html !== "string") { reply({ ok: false, reason: "Invalid QC report" }); return; }
    try {
      chrome.runtime.sendMessage({ type: "save-qc-report", html: data.html, time: data.time }, response => {
        if (chrome.runtime.lastError) reply({ ok: false, reason: chrome.runtime.lastError.message });
        else reply(response || { ok: false, reason: "No response from background" });
      });
    } catch (err) {
      reply({ ok: false, reason: err.message });
    }
  });

  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const data = e.data;
    if (!data || data.type !== "ether-feature-request" || typeof data.id !== "string") return;
    if (data.kind !== "journal" && data.kind !== "errors") return;
    const reply = result => window.postMessage({ type: "ether-feature-result", id: data.id, result }, window.location.origin);
    try {
      chrome.runtime.sendMessage({ type: "ether-feature", kind: data.kind, payload: data.payload }, response => {
        if (chrome.runtime.lastError) {
          reply({ ok: false, reason: chrome.runtime.lastError.message });
          return;
        }
        reply(response || { ok: false, reason: "No response from background" });
      });
    } catch (err) {
      reply({ ok: false, reason: err.message });
    }
  });
window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const data = e.data;
    if (!data || data.source !== "ether-main" || typeof data.id !== "string") return;
    if (data.type !== "ether-sw-ping" && data.type !== "ether-sw-reload") return;
    const reply = payload => window.postMessage(Object.assign({ source: "ether-bridge", type: "ether-sw-pong", id: data.id, request: data.type }, payload), window.location.origin);
    const fail = err => {
      const message = String((err && err.message) || err || "Service worker unavailable");
      reply({ ok: false, invalidated: /context invalidated/i.test(message), error: message });
    };
    const contextGone = () => {
      try { return !chrome.runtime || !chrome.runtime.id; } catch (err) { return true; }
    };
    if (contextGone()) {
      reply({ ok: false, invalidated: true, error: "Extension context invalidated" });
      return;
    }
    let answered = false;
    const fallbackReload = () => {
      if (data.type !== "ether-sw-reload") return false;
      try {
        if (typeof chrome.runtime.reload === "function") {
          answered = true;
          reply({ ok: true, reloading: true, fallback: true });
          setTimeout(() => { try { chrome.runtime.reload(); } catch (err) {} }, 50);
          return true;
        }
      } catch (err) {}
      return false;
    };
    const replyOnce = payload => { if (answered) return; answered = true; reply(payload); };
    // A hung service worker may never call back; fall back to chrome.runtime.reload for reload requests.
    const hangTimer = data.type === "ether-sw-reload" ? setTimeout(() => {
      if (answered) return;
      if (!fallbackReload()) replyOnce({ ok: false, invalidated: contextGone(), error: "Service worker did not respond to reload" });
    }, 1200) : null;
    try {
      chrome.runtime.sendMessage({ type: data.type }, response => {
        if (hangTimer) clearTimeout(hangTimer);
        if (answered) return;
        answered = true;
        let last = null;
        try { last = chrome.runtime.lastError; } catch (err) { last = err; }
        if (last) {
          if (contextGone()) { reply({ ok: false, invalidated: true, error: "Extension context invalidated" }); return; }
          if (fallbackReload()) return;
          fail(last);
          return;
        }
        if (!response) {
          if (fallbackReload()) return;
          reply({ ok: false, invalidated: false, error: "No response from background" });
          return;
        }
        reply(Object.assign({ ok: response.ok !== false }, response));
      });
    } catch (err) {
      if (contextGone() || /context invalidated/i.test(String(err && err.message))) {
        reply({ ok: false, invalidated: true, error: "Extension context invalidated" });
        return;
      }
      if (fallbackReload()) return;
      fail(err);
    }
  });
})();
