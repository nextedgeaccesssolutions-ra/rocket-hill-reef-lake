/**
 * Ether 3.5.0 - Desktop Commander Click Path
 * Zero human intervention click execution via Desktop Commander
 */

const dcClick = {
  enabled: false,
  appPath: '',
  retryCount: 3,
  retryDelay: 500,

  init(config) {
    this.enabled = config.dcMode || false;
    this.appPath = config.dcAppPath || '';
    this.lastClick = null;
    this.clickLog = [];
  },

  async executeClick(button, x, y, direction) {
    if (!this.enabled) return { ok: false, reason: 'DC mode off' };
    if (!button) return { ok: false, reason: 'no button' };

    const target = { x: x || button.x, y: y || button.y };
    if (!target.x || !target.y) return { ok: false, reason: 'no coordinates' };

    // Prevent duplicate clicks within 2 seconds
    const now = Date.now();
    if (this.lastClick && (now - this.lastClick.time) < 2000) {
      return { ok: false, reason: 'duplicate click blocked' };
    }

    for (let attempt = 1; attempt <= this.retryCount; attempt++) {
      try {
        // Move to target
        await this.moveMouse(target.x, target.y);
        await this.delay(80);
        // Press
        await this.pressMouse(target.x, target.y);
        await this.delay(60);
        // Release
        await this.releaseMouse(target.x, target.y);

        this.lastClick = { time: now, x: target.x, y: target.y, direction };
        this.clickLog.push({ ...this.lastClick, attempt });

        return { ok: true, attempt, x: target.x, y: target.y };
      } catch (err) {
        if (attempt === this.retryCount) {
          return { ok: false, reason: err.message, attempt };
        }
        await this.delay(this.retryDelay * attempt);
      }
    }
    return { ok: false, reason: 'max retries reached' };
  },

  async moveMouse(x, y) {
    // Desktop Commander mouse move via CDP
    return new Promise((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.debugger) {
        chrome.debugger.sendCommand(
          { tabId: this.tabId },
          'Input.dispatchMouseEvent',
          { type: 'mouseMoved', x, y },
          () => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(true);
          }
        );
      } else {
        reject(new Error('no debugger available'));
      }
    });
  },

  async pressMouse(x, y) {
    return new Promise((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.debugger) {
        chrome.debugger.sendCommand(
          { tabId: this.tabId },
          'Input.dispatchMouseEvent',
          { type: 'mousePressed', x, y, button: 'left', clickCount: 1 },
          () => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(true);
          }
        );
      } else {
        reject(new Error('no debugger available'));
      }
    });
  },

  async releaseMouse(x, y) {
    return new Promise((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.debugger) {
        chrome.debugger.sendCommand(
          { tabId: this.tabId },
          'Input.dispatchMouseEvent',
          { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 },
          () => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(true);
          }
        );
      } else {
        reject(new Error('no debugger available'));
      }
    });
  },

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  getClickLog() {
    return this.clickLog.slice(-20);
  },

  clearLog() {
    this.clickLog = [];
  }
};

// Fallback: Chrome debugger path if DC fails
const fallbackClick = {
  async execute(button, x, y, direction) {
    const result = await dcClick.executeClick(button, x, y, direction);
    if (!result.ok) {
      // Try element.click() as last resort
      try {
        if (button && button.element) {
          button.element.click();
          return { ok: true, method: 'element.click fallback' };
        }
      } catch (e) {
        return { ok: false, reason: 'all click methods failed' };
      }
    }
    return result;
  }
};

let etherClickPending = false;

function findTradeButton(action) {
  if (action !== 'BUY' && action !== 'SELL') return null;
  const buy = action === 'BUY';
  const selectors = buy
    ? ['.btn-call', '[data-qa="call-button"]', '[data-test="call"]', '[data-test="buy"]', '[class*="btn-call"]']
    : ['.btn-put', '[data-qa="put-button"]', '[data-test="put"]', '[data-test="sell"]', '[class*="btn-put"]'];
  const usable = el => {
    if (!el || el.closest('#ether-card')) return false;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' &&
      !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.classList.contains('disabled');
  };
  for (const selector of selectors) {
    const el = [...document.querySelectorAll(selector)].find(usable);
    if (el) return el;
  }
  const label = buy ? /^(buy|higher|call)(\s|$)/i : /^(sell|lower|put)(\s|$)/i;
  return [...document.querySelectorAll('button, a, [role="button"]')]
    .find(el => usable(el) && label.test((el.textContent || '').trim())) || null;
}

function clickPath(action, confirmBeforeClick) {
  const element = findTradeButton(action);
  if (!element) return Promise.resolve({ ok: false, reason: action + ' button not found or disabled' });
  if (etherClickPending) return Promise.resolve({ ok: false, reason: 'Click already in progress' });

  let rect = element.getBoundingClientRect();
  if (rect.top < 0 || rect.left < 0 || rect.bottom > window.innerHeight || rect.right > window.innerWidth) {
    element.scrollIntoView({ block: 'center', inline: 'center' });
    rect = element.getBoundingClientRect();
  }
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const domClick = () => {
    if (!element.isConnected || element.disabled || element.getAttribute('aria-disabled') === 'true') {
      return { ok: false, reason: 'Trade button is no longer available' };
    }
    if (typeof state !== 'undefined' && (!state.auto || state.paused)) {
      return { ok: false, reason: 'Auto trading stopped' };
    }
    if (typeof confirmBeforeClick === 'function') {
      const confirmation = confirmBeforeClick();
      if (!confirmation.ok) return { ok: false, blocked: true, reason: confirmation.reason };
    }
    element.click();
    return { ok: true, method: 'element.click fallback' };
  };

  const hit = document.elementFromPoint(x, y);
  if (hit && hit !== element && !element.contains(hit)) {
    return Promise.resolve(domClick());
  }

  if (typeof confirmBeforeClick === 'function') {
    const confirmation = confirmBeforeClick();
    if (!confirmation.ok) return Promise.resolve({ ok: false, blocked: true, reason: confirmation.reason });
  }

  etherClickPending = true;
  return new Promise(resolve => {
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    let timer;
    const finish = result => {
      clearTimeout(timer);
      window.removeEventListener('message', onResult);
      etherClickPending = false;
      resolve(result);
    };
    const onResult = e => {
      if (e.source !== window || e.origin !== window.location.origin) return;
      const msg = e.data;
      if (!msg || msg.type !== 'ether-click-result' || msg.id !== id) return;
      if (msg.ok) finish({ ok: true, method: 'chrome.debugger' });
      else if (msg.fallback) {
        try { finish(domClick()); }
        catch (err) { finish({ ok: false, reason: err.message }); }
      } else finish({ ok: false, reason: msg.reason || 'Click failed' });
    };
    window.addEventListener('message', onResult);
    // Do not retry after a timeout: the original click may still have executed.
    timer = setTimeout(() => finish({ ok: false, reason: 'Click response timed out' }), 4000);
    try {
      window.postMessage({ type: 'aurea-press', id, x, y, side: action }, window.location.origin);
    } catch (err) {
      try { finish(domClick()); }
      catch (e) { finish({ ok: false, reason: e.message }); }
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { dcClick, fallbackClick, clickPath };
}
