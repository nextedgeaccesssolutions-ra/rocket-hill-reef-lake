import { useSyncExternalStore } from "react";

export type Pair = {
  id: string;
  base: string;
  quote: string;
  anchor: number;
  digits: number;
  payout: number;
  vol: number;
};

export type Candle = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
};

export const CANDLE_MS = 5000;

export const FRAMES = [
  { id: "s5", label: "S5", multiple: 1 },
  { id: "s15", label: "S15", multiple: 3 },
  { id: "m1", label: "M1", multiple: 12 },
] as const;

export type FrameId = (typeof FRAMES)[number]["id"];

export function frameById(id: string | undefined) {
  return FRAMES.find((frame) => frame.id === id) ?? FRAMES[0];
}

export function aggregateCandles(candles: Candle[], multiple: number) {
  if (multiple <= 1 || candles.length === 0) return candles;
  const span = CANDLE_MS * multiple;
  const groups = new Map<number, Candle[]>();
  for (const candle of candles) {
    const key = Math.floor(candle.t / span) * span;
    const list = groups.get(key);
    if (list) list.push(candle);
    else groups.set(key, [candle]);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, slice]) => ({
      t,
      o: slice[0]!.o,
      h: Math.max(...slice.map((candle) => candle.h)),
      l: Math.min(...slice.map((candle) => candle.l)),
      c: slice[slice.length - 1]!.c,
    }));
}

export function payoutFor(pair: Pair, expirySec: number) {
  const bump =
    expirySec <= 3 ? -0.08 : expirySec <= 5 ? -0.06 : expirySec <= 10 ? -0.03 : expirySec <= 15 ? 0 : expirySec <= 30 ? 0.03 : expirySec <= 60 ? 0.05 : expirySec <= 120 ? 0.07 : 0.09;
  return Math.round(Math.min(0.92, Math.max(0.52, pair.payout + bump)) * 100) / 100;
}

export const PAIRS: Pair[] = [
  { id: "usdclp", base: "USD", quote: "CLP", anchor: 867.39, digits: 4, payout: 0.68, vol: 0.000045 },
  { id: "eurusd", base: "EUR", quote: "USD", anchor: 1.08642, digits: 5, payout: 0.82, vol: 0.00009 },
  { id: "gbpjpy", base: "GBP", quote: "JPY", anchor: 188.426, digits: 3, payout: 0.76, vol: 0.00011 },
  { id: "usdphp", base: "USD", quote: "PHP", anchor: 58.425, digits: 3, payout: 0.7, vol: 0.00008 },
  { id: "xauusd", base: "XAU", quote: "USD", anchor: 2386.4, digits: 2, payout: 0.74, vol: 0.00014 },
  { id: "btcusd", base: "BTC", quote: "USD", anchor: 97250, digits: 2, payout: 0.85, vol: 0.00028 },
];

export function pairById(id: string) {
  return PAIRS.find((pair) => pair.id === id) ?? PAIRS[0];
}

export function pairLabel(pair: Pair) {
  return `${pair.base}/${pair.quote} OTC`;
}

export function money(n: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function compactAmount(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function formatDuration(sec: number) {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const p = (v: number) => String(v).padStart(2, "0");
  return `${p(h)}:${p(m)}:${p(s)}`;
}

export function formatRemain(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatUtc8(ts: number) {
  if (!ts) return "--:--:--";
  const d = new Date(ts + 8 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

export function formatPrice(n: number, digits: number) {
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(digits);
}

export function sma(values: number[], period: number) {
  const out: Array<number | null> = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= period) sum -= values[i - period]!;
    out.push(i >= period - 1 ? sum / period : null);
  }
  return out;
}

export function rsi(values: number[], period: number) {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i]! - values[i - 1]!;
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  const at = (ag: number, al: number) => (al === 0 ? 100 : 100 - 100 / (1 + ag / al));
  out[period] = at(avgGain, avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i]! - values[i - 1]!;
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = at(avgGain, avgLoss);
  }
  return out;
}

export type Print = {
  id: number;
  pairId: string;
  price: number;
  up: boolean;
};

export type MarketSnap = {
  ready: boolean;
  now: number;
  prices: Record<string, number>;
  candles: Record<string, Candle[]>;
  sentiment: number;
  remainMs: number;
  prints: Print[];
};

const EMPTY_MARKET: MarketSnap = {
  ready: false,
  now: 0,
  prices: {},
  candles: {},
  sentiment: 0.5,
  remainMs: CANDLE_MS,
  prints: [],
};

let snap: MarketSnap = EMPTY_MARKET;
const listeners = new Set<() => void>();
const momenta: Record<string, number> = {};
let timer: ReturnType<typeof setInterval> | null = null;
let runners = 0;
let sentiment = 0.5;
let printSeq = 1;

type Resolver = (now: number, prices: Record<string, number>) => void;
let resolver: Resolver | null = null;

export function onResolve(fn: Resolver) {
  resolver = fn;
}

function emit(next: MarketSnap) {
  snap = next;
  listeners.forEach((listener) => listener());
}

export function getMarket() {
  return snap;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function onMarket(listener: () => void) {
  return subscribe(listener);
}

export function useMarket() {
  return useSyncExternalStore(subscribe, getMarket, () => EMPTY_MARKET);
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function pushPrice(pair: Pair, price: number, momentum: number, drift: number) {
  const gap = (pair.anchor - price) / pair.anchor;
  const reversion = gap * 0.01;
  const shock = (Math.random() - 0.5) * pair.vol * 2;
  const nextM = momentum * 0.7 + shock + reversion + drift;
  const nextP = clamp(price * (1 + nextM), pair.anchor * 0.99, pair.anchor * 1.01);
  return { price: nextP, momentum: nextM };
}

function seedPair(pair: Pair, now: number) {
  const candles: Candle[] = [];
  let price = pair.anchor * 0.9975;
  let momentum = 0;
  const count = 96;
  const bucket = Math.floor(now / CANDLE_MS) * CANDLE_MS;
  for (let i = count; i >= 0; i--) {
    const phase = (count - i) / count;
    const drift =
      phase < 0.3 ? -pair.vol * 0.4 : phase < 0.68 ? pair.vol * 0.38 : (Math.random() - 0.5) * pair.vol * 0.15;
    const open = price;
    let high = price;
    let low = price;
    for (let step = 0; step < 6; step++) {
      const next = pushPrice(pair, price, momentum, drift);
      price = next.price;
      momentum = next.momentum;
      high = Math.max(high, price);
      low = Math.min(low, price);
    }
    candles.push({ t: bucket - i * CANDLE_MS, o: open, h: high, l: low, c: price });
  }
  return { candles, price, momentum };
}

function bootTape() {
  const now = Date.now();
  const prices: Record<string, number> = {};
  const candles: Record<string, Candle[]> = {};
  for (const pair of PAIRS) {
    const seeded = seedPair(pair, now);
    prices[pair.id] = seeded.price;
    candles[pair.id] = seeded.candles;
    momenta[pair.id] = seeded.momentum;
  }
  sentiment = 0.48 + Math.random() * 0.08;
  emit({
    ready: true,
    now,
    prices,
    candles,
    sentiment,
    remainMs: CANDLE_MS - (now % CANDLE_MS),
    prints: [],
  });
}

function foldCandle(list: Candle[], now: number, price: number) {
  const bucket = Math.floor(now / CANDLE_MS) * CANDLE_MS;
  const last = list[list.length - 1];
  if (!last || last.t !== bucket) {
    return [...list, { t: bucket, o: price, h: price, l: price, c: price }].slice(-180);
  }
  return [
    ...list.slice(0, -1),
    {
      t: last.t,
      o: last.o,
      h: Math.max(last.h, price),
      l: Math.min(last.l, price),
      c: price,
    },
  ];
}

function step() {
  if (!snap.ready) return;
  const now = Date.now();
  const prices = { ...snap.prices };
  const candles = { ...snap.candles };
  const prints = snap.prints.slice();
  for (const pair of PAIRS) {
    const prev = prices[pair.id] ?? pair.anchor;
    const next = pushPrice(pair, prev, momenta[pair.id] ?? 0, 0);
    prices[pair.id] = next.price;
    momenta[pair.id] = next.momentum;
    candles[pair.id] = foldCandle(candles[pair.id] ?? [], now, next.price);
    prints.push({ id: printSeq++, pairId: pair.id, price: next.price, up: next.price >= prev });
  }
  sentiment = clamp(sentiment + (Math.random() - 0.5) * 0.012, 0.34, 0.66);
  emit({
    ready: true,
    now,
    prices,
    candles,
    sentiment,
    remainMs: CANDLE_MS - (now % CANDLE_MS),
    prints: prints.slice(-120),
  });
  resolver?.(now, prices);
}

export function startMarket() {
  runners += 1;
  if (runners === 1) {
    bootTape();
    timer = setInterval(step, 250);
  }
  return () => {
    runners -= 1;
    if (runners <= 0) {
      runners = 0;
      if (timer) clearInterval(timer);
      timer = null;
    }
  };
}
