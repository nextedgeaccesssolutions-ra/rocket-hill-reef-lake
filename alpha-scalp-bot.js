/**
 * Alpha Scalp Bot — fast-pass scalping module for Ether 3.5.0
 * Adaptive momentum + volatility filter, single computation pass.
 * Designed for 3s / 10s / 30s durations. No multi-agent debate.
 */

const ALPHA = {
  minTicks: 8,
  rsiPeriod: 5,
  volWindow: 14,
  volThreshold: 0.0008,   // skip if candle range below this (dead market)
  momentumStreak: 3,     // consecutive same-direction ticks
  cooldownMs: 5000,
  maxSignalsPerHour: 40
};

function alphaScalpSignal(ticks, duration) {
  if (!ticks || ticks.length < ALPHA.minTicks) {
    return { action: 'WAIT', reason: 'insufficient ticks' };
  }

  const recent = ticks.slice(-ALPHA.volWindow);
  const prices = recent.map(t => t.price);
  const n = prices.length;

  // Volatility gate — skip dead markets
  const ranges = [];
  for (let i = 1; i < n; i++) ranges.push(Math.abs(prices[i] - prices[i - 1]));
  const avgRange = ranges.reduce((a, b) => a + b, 0) / ranges.length;
  if (avgRange < ALPHA.volThreshold) {
    return { action: 'WAIT', reason: 'volatility too low' };
  }

  // RSI 5
  let gains = 0, losses = 0;
  for (let i = 1; i < n; i++) {
    const d = prices[i] - prices[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  const rsi = losses === 0 ? 100 : 100 - 100 / (1 + gains / losses);

  // Momentum streak
  let streak = 1, dir = 0;
  for (let i = n - 1; i > 0; i--) {
    const d = prices[i] - prices[i - 1];
    if (d === 0) continue;
    const thisDir = d > 0 ? 1 : -1;
    if (dir === 0) dir = thisDir;
    if (thisDir !== dir) break;
    streak++;
  }

  // Duration-aware thresholds
  const buyRsiMax = duration <= 10 ? 58 : 55;
  const sellRsiMin = duration <= 10 ? 42 : 45;

  let action = 'WAIT', confidence = 0;
  if (dir === 1 && streak >= ALPHA.momentumStreak && rsi < buyRsiMax) {
    action = 'BUY';
    confidence = Math.min(95, 50 + streak * 8 + (buyRsiMax - rsi));
  } else if (dir === -1 && streak >= ALPHA.momentumStreak && rsi > sellRsiMin) {
    action = 'SELL';
    confidence = Math.min(95, 50 + streak * 8 + (rsi - sellRsiMin));
  }

  return { action, confidence: Math.round(confidence), reason: `streak ${streak} dir ${dir} rsi ${rsi.toFixed(1)}` };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { alphaScalpSignal, ALPHA };
}
