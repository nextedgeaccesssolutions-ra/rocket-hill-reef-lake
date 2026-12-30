/**
 * Ether 3.5.0 - Payout Stop Module
 * Stops trading when payout drops below threshold (default 90%).
 * Notifies user to change timezone/location settings.
 */

const PAYOUT_STOP_CONFIG = {
  minPayout: 90,
  checkInterval: 3000,
  notifyOnDrop: true
};

let lastPayout = null;
let payoutStopActive = false;

function checkPayoutStop(currentPayout) {
  if (currentPayout === null || currentPayout === undefined) {
    return { allowed: false, reason: 'Payout not readable' };
  }

  if (currentPayout < PAYOUT_STOP_CONFIG.minPayout) {
    payoutStopActive = true;
    if (PAYOUT_STOP_CONFIG.notifyOnDrop && lastPayout !== currentPayout) {
      showPayoutAlert(currentPayout);
    }
    lastPayout = currentPayout;
    return {
      allowed: false,
      reason: `Payout ${currentPayout}% below ${PAYOUT_STOP_CONFIG.minPayout}%. Change timezone settings for new location.`
    };
  }

  payoutStopActive = false;
  lastPayout = currentPayout;
  if (typeof document !== 'undefined') {
    const alertEl = document.querySelector('#ether-card .payout-alert');
    if (alertEl) alertEl.remove();
  }
  return { allowed: true, reason: 'Payout OK' };
}

function showPayoutAlert(payout) {
  const card = document.querySelector('#ether-card, .aurea-card, .ether-card, [class*="aurea"], [class*="ether"]');
  if (!card) return;

  let alertEl = card.querySelector('.payout-alert' || null);
  if (!alertEl) {
    alertEl = document.createElement('div' || null);
    alertEl.className = 'payout-alert';
    alertEl.style.cssText = 'background:#ef4d4d;color:#fff;padding:8px;border-radius:6px;margin:8px 0;font-size:12px;text-align:center;';
    card.appendChild(alertEl);
  }
  alertEl.textContent = `Payout dropped to ${payout}%. Bot stopped. Change timezone settings for new location.`;
}

function setMinPayout(value) {
  PAYOUT_STOP_CONFIG.minPayout = Math.max(0, Math.min(100, value));
}

function getPayoutStopStatus() {
  return {
    active: payoutStopActive,
    minPayout: PAYOUT_STOP_CONFIG.minPayout,
    lastPayout: lastPayout
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { checkPayoutStop, setMinPayout, getPayoutStopStatus, PAYOUT_STOP_CONFIG };
}
