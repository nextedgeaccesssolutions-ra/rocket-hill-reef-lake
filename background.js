const clicks = new Map();

function press(tabId, x, y, done) {
  const target = { tabId };
  chrome.debugger.attach(target, "1.3", () => {
    if (chrome.runtime.lastError) {
      const reason = chrome.runtime.lastError.message;
      console.warn("Attach failed:", reason);
      done(false, reason, true);
      return;
    }
    const finish = (ok, reason, fallback = false) => {
      chrome.debugger.detach(target, () => {
        if (chrome.runtime.lastError) console.warn("Detach failed:", chrome.runtime.lastError.message);
        done(ok, reason, fallback);
      });
    };
    const cmd = (method, params, cb) => {
      chrome.debugger.sendCommand(target, method, params, () => {
        const error = chrome.runtime.lastError;
        if (error) console.warn(method, "failed:", error.message);
        cb(!error, error && error.message);
      });
    };
    cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, (moved, moveError) => {
      if (!moved) { finish(false, moveError, true); return; }
      cmd("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }, (pressed, pressError) => {
        if (!pressed) { finish(false, pressError, false); return; }
        setTimeout(() => {
          cmd("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }, (released, releaseError) => {
            finish(released, releaseError, false);
          });
        }, 80);
      });
    });
  });
}

function handleEtherClick(msg, sender, sendResponse) {
  if (msg && msg.type === "click" && sender.tab) {
    const key = sender.tab.id;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) {
      sendResponse({ ok: false, reason: "Invalid click coordinates" });
      return;
    }
    if (clicks.has(key)) {
      if (etherScreenshotTabs.has(key)) {
        const started = Date.now();
        const waitForScreenshot = () => {
          if (!clicks.has(key)) {
            handleEtherClick(msg, sender, sendResponse);
          } else if (Date.now() - started < 2000) {
            setTimeout(waitForScreenshot, 100);
          } else {
            sendResponse({ ok: false, reason: "busy" });
          }
        };
        setTimeout(waitForScreenshot, 100);
        return true;
      }
      sendResponse({ ok: false, reason: "busy" });
      return;
    }
    clicks.set(key, true);
    try {
      press(key, msg.x, msg.y, (ok, reason, fallback) => {
        clicks.delete(key);
        sendResponse({ ok, reason, fallback });
      });
    } catch (err) {
      clicks.delete(key);
      sendResponse({ ok: false, reason: err.message });
    }
    return true;
  }
}
chrome.runtime.onMessage.addListener(handleEtherClick);
const etherScreenshotTabs = new Set();

// Journal and error-report requests from the isolated Pocket Option bridge.
let etherJournalQueue = Promise.resolve();

async function etherDebuggerScreenshot(tabId) {
  if (clicks.has(tabId)) throw new Error("Trade click is in progress");
  const target = { tabId };
  clicks.set(tabId, true);
  etherScreenshotTabs.add(tabId);
  let attached = false;
  try {
    await chrome.debugger.attach(target, "1.3");
    attached = true;
    const result = await chrome.debugger.sendCommand(target, "Page.captureScreenshot", { format: "png" });
    if (!result || !result.data) throw new Error("Screenshot was empty");
    return "data:image/png;base64," + result.data;
  } finally {
    if (attached) {
      try { await chrome.debugger.detach(target); } catch (e) {}
    }
    clicks.delete(tabId);
    etherScreenshotTabs.delete(tabId);
  }
}

async function saveEtherJournal(trade, sender) {
  if (!trade || (trade.action !== "BUY" && trade.action !== "SELL")) throw new Error("Invalid journal trade");
  const tab = await chrome.tabs.get(sender.tab.id);
  const timestamp = new Date(Number.isFinite(trade.time) ? trade.time : Date.now()).toISOString().replace(/[:.]/g, "-");
  const pair = String(trade.pair || "UNKNOWN").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "UNKNOWN";
  const base = "Ether-Journal/" + timestamp + "_" + pair + "_" + trade.action;
  let screenshot = null;
  let screenshotError = null;

  try {
    const active = await chrome.tabs.get(tab.id);
    if (!active.active) throw new Error("Trading tab is not active");
    screenshot = await chrome.tabs.captureVisibleTab(active.windowId, { format: "png" });
    const after = await chrome.tabs.get(tab.id);
    if (!after.active) {
      screenshot = null;
      throw new Error("Active tab changed during capture");
    }
  } catch (e) {
    screenshotError = e.message;
    try {
      screenshot = await etherDebuggerScreenshot(tab.id);
      screenshotError = null;
    } catch (fallbackError) {
      screenshotError += "; debugger capture: " + fallbackError.message;
    }
  }

  let screenshotSaved = false;
  if (screenshot) {
    try {
      await chrome.downloads.download({
        url: screenshot,
        filename: base + ".png",
        conflictAction: "uniquify",
        saveAs: false
      });
      screenshotSaved = true;
    } catch (e) {
      screenshotError = e.message;
    }
  }

  const metadata = {
    id: String(trade.id || ""),
    time: new Date(Number.isFinite(trade.time) ? trade.time : Date.now()).toISOString(),
    pair: String(trade.pair || ""),
    action: trade.action,
    price: Number(trade.price),
    duration: Number(trade.duration),
    payout: Number(trade.payout),
    mode: String(trade.mode || ""),
    cooldownMs: Number(trade.cooldownMs) || null,
    screenshot: screenshotSaved ? base + ".png" : null,
    screenshotError
  };
  await chrome.downloads.download({
    url: "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(metadata, null, 2)),
    filename: base + ".json",
    conflictAction: "uniquify",
    saveAs: false
  });
  return { ok: screenshotSaved, reason: screenshotError, filename: base, metadataSaved: true };
}

async function saveEtherLocationStopJournal(entry) {
  if (!entry || !["location-stop", "location-auto-switch", "location-daily-stop"].includes(entry.type)) throw new Error("Invalid location stop journal entry");
  const when = Number.isFinite(entry.time) ? entry.time : Date.now();
  const timestamp = new Date(when).toISOString().replace(/[:.]/g, "-");
  const location = String(entry.location || entry.locationKey || "UNKNOWN").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "UNKNOWN";
  const base = "Ether-Journal/" + timestamp + "_" + entry.type + "_" + location;
  const metadata = {
    type: entry.type,
    time: new Date(when).toISOString(),
    timestamp: new Date(when).toISOString(),
    fromZone: String(entry.fromZone || entry.locationKey || ""),
    toZone: entry.toZone ? String(entry.toZone) : null,
    consecutiveLosses: Number(entry.consecutiveLosses) || 0,
    autoSwitchCount: Number(entry.autoSwitchCount) || 0,
    dailyWins: Number(entry.dailyWins) || 0,
    dailyLosses: Number(entry.dailyLosses) || 0,
    sessionDay: String(entry.sessionDay || ""),
    location: String(entry.location || ""),
    locationKey: String(entry.locationKey || ""),
    wins: Number(entry.wins) || 0,
    losses: Number(entry.losses) || 0,
    reason: String(entry.reason || "")
  };
  await chrome.downloads.download({
    url: "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(metadata, null, 2)),
    filename: base + ".json",
    conflictAction: "uniquify",
    saveAs: false
  });
  return { ok: true, filename: base, metadataSaved: true };
}

let etherErrorDelivery = Promise.resolve();
async function deliverEtherErrors(batch) {
  if (!batch || typeof batch.text !== "string" || !Array.isArray(batch.errors)) throw new Error("Invalid error batch");
  const clean = {
    text: batch.text.slice(0, 12000),
    errors: batch.errors.slice(0, 20),
    createdAt: Date.now()
  };
  await chrome.storage.local.set({ ether_error_batch_latest: clean });
  const tabs = await chrome.tabs.query({ url: ["https://grok.com/*"] });
  tabs.sort((a, b) => Number(b.active) - Number(a.active));
  let reason = "No Grok chat tab is open";
  for (const tab of tabs) {
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { type: "ether-grok-errors", text: clean.text });
      if (response && response.ok) return { ok: true, delivered: "draft" };
      if (response && response.reason) reason = response.reason;
    } catch (e) {
      reason = "Grok chat tab is not ready; reload that tab";
    }
  }
  return { ok: false, reason };
}

async function saveEtherQCReport(msg) {
  if (!msg || typeof msg.html !== "string" || !msg.html.trim()) throw new Error("Invalid QC report");
  if (msg.html.length > 5 * 1024 * 1024) throw new Error("QC report is too large");
  const when = Number.isFinite(msg.time) ? msg.time : Date.now();
  const timestamp = new Date(when).toISOString().replace(/[:.]/g, "-");
  const filename = "Ether-Journal/" + timestamp + "_qc-report.html";
  const bytes = new TextEncoder().encode(msg.html);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  await chrome.downloads.download({
    url: "data:text/html;charset=utf-8;base64," + btoa(binary),
    filename,
    conflictAction: "uniquify",
    saveAs: false
  });
  return { ok: true, filename };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || (msg.type !== "save-qc-report" && msg.type !== "ether-qc-save")) return;
  if (!sender || !sender.tab) return;
  let url;
  try { url = new URL(sender.url || sender.tab.url || ""); } catch (e) { return; }
  if (url.protocol !== "https:" || !(url.hostname === "pocketoption.com" || url.hostname.endsWith(".pocketoption.com"))) return;
  saveEtherQCReport(msg).then(sendResponse, e => sendResponse({ ok: false, reason: e.message }));
  return true;
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== "ether-feature" || !sender.tab) return;
  let url;
  try { url = new URL(sender.url || sender.tab.url || ""); } catch (e) { return; }
  if (url.protocol !== "https:" || !(url.hostname === "pocketoption.com" || url.hostname.endsWith(".pocketoption.com"))) return;

  let task;
  if (msg.kind === "journal") {
    task = etherJournalQueue.then(() => msg.payload && ["location-stop", "location-auto-switch", "location-daily-stop"].includes(msg.payload.type)
      ? saveEtherLocationStopJournal(msg.payload)
      : saveEtherJournal(msg.payload, sender));
    etherJournalQueue = task.catch(() => {});
  } else if (msg.kind === "errors") {
    task = etherErrorDelivery.then(() => deliverEtherErrors(msg.payload));
    etherErrorDelivery = task.catch(() => {});
  } else {
    return;
  }
  task.then(sendResponse, e => sendResponse({ ok: false, reason: e.message }));
  return true;
});

// Ether 3.5.8: service worker status ping + reload (wake/refresh button on the Ether card).
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || (msg.type !== "ether-sw-ping" && msg.type !== "ether-sw-reload")) return;
  if (msg.type === "ether-sw-ping") {
    let version = "";
    try { version = chrome.runtime.getManifest().version; } catch (e) {}
    sendResponse({ ok: true, alive: true, ts: Date.now(), version });
    return;
  }
  sendResponse({ ok: true, reloading: true });
  setTimeout(() => { try { chrome.runtime.reload(); } catch (e) { console.warn("Ether SW reload failed:", e); } }, 150);
});
