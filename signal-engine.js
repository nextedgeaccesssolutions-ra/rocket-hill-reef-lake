/**
 * Ether 3.5.0 — Signal Engine (Fast-Pass Scalping)
 * Single-pass: momentum + RSI 5 + Bollinger band edge.
 * No multi-agent debate. Millisecond execution.
 */

function signalEngine(ticks, payout, duration) {
  if (!ticks || ticks.length < 12) {
    return { action: 'WAIT', reason: 'insufficient ticks', confidence: 0 };
  }
  if (payout < 90) {
    return { action: 'WAIT', reason: 'payout below 90%', confidence: 0 };
  }

  const last = ticks.slice(-10);
  const prices = last.map(t => t.price ?? t.close);
  const n = prices.length;

  // --- 3-tick momentum ---
  let up = 0, down = 0;
  for (let i = n - 3; i < n; i++) {
    if (prices[i] > prices[i - 1]) up++;
    else if (prices[i] < prices[i - 1]) down++;
  }

  // --- RSI 5 ---
  let gains = 0, losses = 0;
  for (let i = 1; i < n; i++) {
    const d = prices[i] - prices[i - 1];
    if (d > 0) gains += d;
    else losses -= d;
  }
  const rsi = gains === 0 && losses === 0 ? 50 : losses === 0 ? 100 : 100 - (100 / (1 + gains / losses));

  // --- Bollinger 20, 2 SD ---
  const all = ticks.slice(-20).map(t => t.price ?? t.close);
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  const variance = all.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / all.length;
  const sd = Math.sqrt(variance);
  const upper = mean + 2 * sd;
  const lower = mean - 2 * sd;
  const lastPrice = prices[n - 1];
  const bandPos = sd === 0 ? 0.5 : (lastPrice - lower) / (upper - lower); // 0 = lower band, 1 = upper band

  // --- Decision ---
  let action = 'WAIT';
  let confidence = 0;
  let reason = '';

  if (up >= 2 && rsi < 60 && bandPos < 0.85) {
    action = 'BUY';
    confidence = Math.min(95, 50 + up * 10 + (60 - rsi) * 0.5);
    reason = '3-tick up momentum, RSI ' + rsi.toFixed(1) + ', band ' + (bandPos * 100).toFixed(0) + '%';
  } else if (down >= 2 && rsi > 40 && bandPos > 0.15) {
    action = 'SELL';
    confidence = Math.min(95, 50 + down * 10 + (rsi - 40) * 0.5);
    reason = '3-tick down momentum, RSI ' + rsi.toFixed(1) + ', band ' + (bandPos * 100).toFixed(0) + '%';
  }

  // Follow sustained momentum when no reversal signal is present.
  if (action === 'WAIT' && sd > 0) {
    if (up >= 2 && lastPrice > prices[n - 2] && lastPrice > prices[n - 4]) {
      action = 'BUY';
      confidence = 50 + up * 10;
      reason = 'Upward momentum, RSI ' + rsi.toFixed(1) + ', band ' + (bandPos * 100).toFixed(0) + '%';
    } else if (down >= 2 && lastPrice < prices[n - 2] && lastPrice < prices[n - 4]) {
      action = 'SELL';
      confidence = 50 + down * 10;
      reason = 'Downward momentum, RSI ' + rsi.toFixed(1) + ', band ' + (bandPos * 100).toFixed(0) + '%';
    } else {
      reason = 'Waiting for a directional signal';
    }
  }

  // For 3-second trades, use the latest movement if it agrees with the short-term direction.
  if (action === 'WAIT' && duration <= 3 && sd > 0) {
    const previous = prices[n - 2];
    const net = lastPrice - prices[n - 4];
    if (lastPrice > previous && net > 0) {
      action = 'BUY';
      confidence = 70;
      reason = '3s upward movement, RSI ' + rsi.toFixed(1);
    } else if (lastPrice < previous && net < 0) {
      action = 'SELL';
      confidence = 70;
      reason = '3s downward movement, RSI ' + rsi.toFixed(1);
    }
  }

  // Duration-aware adjustment
  if (duration <= 10 && action !== 'WAIT' && confidence < 70) {
    action = 'WAIT';
    reason = 'confidence too low for ' + duration + 's expiry';
  }
  if (action === 'WAIT' && !reason) reason = 'Waiting for a directional signal';

  return { action, confidence: Math.round(confidence), conf: Math.round(confidence), reason, rsi: rsi.toFixed(1), bandPos: (bandPos * 100).toFixed(0) };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { signalEngine };
}
