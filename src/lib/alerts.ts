import { rsi, type MarketSnap } from "@/lib/market";

export const ALERT_DURATIONS = [3, 5, 10, 15, 30] as const;

export type Idea = {
  side: "buy" | "sell";
  reason: string;
};

function fromCloses(closes: number[], source: string): Idea | null {
  if (closes.length < 16) return null;
  const values = rsi(closes, 14);
  const reading = values[values.length - 1];
  const prevClose = closes[closes.length - 2];
  const lastClose = closes[closes.length - 1];
  if (reading == null || prevClose == null || lastClose == null) return null;
  const rsiBit = `${source}RSI 14 ${reading.toFixed(0)}`;
  if (reading <= 30 && lastClose > prevClose) {
    return { side: "buy", reason: `Snap up · ${rsiBit}` };
  }
  if (reading >= 70 && lastClose < prevClose) {
    return { side: "sell", reason: `Snap down · ${rsiBit}` };
  }
  return null;
}

export function readSignal(snap: MarketSnap, pairId: string): Idea | null {
  if (!snap.ready) return null;
  return fromCloses(snap.candles[pairId]?.map((candle) => candle.c) ?? [], "");
}

export function readTickSignal(prices: number[]): Idea | null {
  return fromCloses(prices, "WebSocket · ");
}
