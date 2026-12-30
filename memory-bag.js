const memoryBag = {
  trades: [],
  maxSize: 200,

  add(trade) {
    this.trades.push(trade);
    if (this.trades.length > this.maxSize) this.trades.shift();
    this.save();
  },

  getRecent(n = 10) {
    return this.trades.slice(-n);
  },

  getWinRate(n = 20) {
    const recent = this.getRecent(n);
    if (!recent.length) return null;
    const wins = recent.filter(t => t.result === 'win').length;
    return { rate: wins / recent.length, wins, total: recent.length };
  },

  getBestDuration() {
    const byDuration = {};
    for (const t of this.trades) {
      if (!byDuration[t.duration]) byDuration[t.duration] = { wins: 0, total: 0 };
      byDuration[t.duration].total++;
      if (t.result === 'win') byDuration[t.duration].wins++;
    }
    let best = null, bestRate = 0;
    for (const [dur, stats] of Object.entries(byDuration)) {
      const rate = stats.wins / stats.total;
      if (rate > bestRate && stats.total >= 5) {
        bestRate = rate;
        best = { duration: dur, rate, wins: stats.wins, total: stats.total };
      }
    }
    return best;
  },

  getPairStats(pair) {
    const pairTrades = this.trades.filter(t => t.pair === pair);
    if (!pairTrades.length) return null;
    const wins = pairTrades.filter(t => t.result === 'win').length;
    return { pair, rate: wins / pairTrades.length, wins, total: pairTrades.length };
  },

  getCoolingPairs(maxLosses = 3) {
    const cooling = [];
    const byPair = {};
    for (const t of this.trades.slice(-30)) {
      if (!byPair[t.pair]) byPair[t.pair] = [];
      byPair[t.pair].push(t);
    }
    for (const [pair, trades] of Object.entries(byPair)) {
      let streak = 0;
      for (let i = trades.length - 1; i >= 0; i--) {
        if (trades[i].result === 'loss') streak++;
        else break;
      }
      if (streak >= maxLosses) cooling.push(pair);
    }
    return cooling;
  },

  save() {
    try {
      localStorage.setItem('etherMemory', JSON.stringify(this.trades));
    } catch (e) {
      console.warn('Ether memory save failed:', e.message);
    }
  },

  load(done) {
    try {
      const s = localStorage.getItem('etherMemory');
      const data = s ? JSON.parse(s) : null;
      if (Array.isArray(data)) this.trades = data;
    } catch (e) {
      console.warn('Ether memory load failed:', e.message);
    }
    if (done) done(this.trades);
  }
};
