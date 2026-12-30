/**
 * Ether 3.5.0 — Backtest Replay Module
 * Loads stored candle history from memory bag, runs signal engine
 * against past data without real money, shows simulated win rate.
 */

const fs = require('fs').promises;
const path = require('path');;

const MEMORY_DIR = path.join(process.env.USERPROFILE || '', 'Documents', 'Ether-Journal');;

async function loadCandleHistory(pair, days = 7) {
  const results = [];
  const now = new Date();
  for (let d = 0; d < days; d++) {
    const date = new Date(now.getTime() - d * 86400000);
    const folder = date.toISOString().slice(0, 10);
    const filePath = path.join(MEMORY_DIR, folder, `${pair.replace(/\//g, '-')}.json`);
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const data = JSON.parse(raw);
      if (Array.isArray(data.candles)) results.push(...data.candles);
    } catch (_) { /* no data for that day */ }
  }
  return results.sort((a, b) => a.time - b.time);
}

function runBacktest(candles, signalEngine, payout = 92) {
  let wins = 0, losses = 0, skipped = 0;
  const trades = [];
  for (let i = 20; i < candles.length - 1; i++) {
    const window = candles.slice(Math.max(0, i - 30), i + 1);
    const signal = signalEngine(window, payout, 30);
    if (signal.action === 'WAIT') { skipped++; continue; }
    const next = candles[i + 1];
    const won = signal.action === 'BUY'
      ? next.close > candles[i].close
      : next.close < candles[i].close;
    if (won) wins++; else losses++;
    trades.push({ time: candles[i].time, action: signal.action, won, confidence: signal.confidence });
  }
  const total = wins + losses;
  const winRate = total ? (wins / total * 100).toFixed(1) : 0;
  const breakEven = 100 / (100 + payout);
  return {
    wins, losses, skipped, total,
    winRate: Number(winRate),
    breakEven: (breakEven * 100).toFixed(1),
    profitable: Number(winRate) > breakEven * 100,
    trades: trades.slice(-50)
  };
}

async function replayAll(pairs = ['AUD/CAD OTC', 'EUR/USD OTC', 'USD/CLP OTC']) {
  const summary = {};
  for (const pair of pairs) {
    const candles = await loadCandleHistory(pair);
    if (candles.length < 50) {
      summary[pair] = { error: 'insufficient data', candles: candles.length };
      continue;
    }
    // signalEngine is expected to be injected globally by content.js
    const engine = globalThis.signalEngine || ((ticks) => ({ action: 'WAIT', reason: 'no engine' }));
    summary[pair] = runBacktest(candles, engine);
  }
  return summary;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { loadCandleHistory, runBacktest, replayAll };
}
