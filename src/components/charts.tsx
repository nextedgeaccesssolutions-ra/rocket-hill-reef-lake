import { useCallback, useEffect, useRef } from "react";
import type { Candle } from "@/lib/market";
import { aggregateCandles, CANDLE_MS, formatPrice, formatRemain, formatUtc8, frameById, rsi, sma, useMarket } from "@/lib/market";
import type { ChartMode, Trade } from "@/lib/desk-store";
import { useDesk } from "@/lib/desk-store";

function token(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function useCanvasPaint(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const paint = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width < 2 || height < 2) return;
      const nextW = Math.floor(width * dpr);
      const nextH = Math.floor(height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      draw(ctx, width, height);
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);
  return ref;
}

function yScale(min: number, max: number, top: number, height: number) {
  const span = max - min || 1;
  return (value: number) => top + ((max - value) / span) * height;
}

type CandleProps = {
  pairId: string;
  digits: number;
  mode: ChartMode;
  showFast: boolean;
  showSlow: boolean;
  showRange: boolean;
  shift: number;
  onShift: (shift: number) => void;
};

export function CandleChart({
  pairId,
  digits,
  mode,
  showFast,
  showSlow,
  showRange,
  shift,
  onShift,
}: CandleProps) {
  const market = useMarket();
  const trades = useDesk((state) => state.trades);
  const frame = frameById(useDesk((state) => state.frame));
  const candles = aggregateCandles(market.candles[pairId] ?? [], frame.multiple);
  const expirySec = useDesk((state) => state.expirySec);
  const drag = useRef<{ x: number; shift: number } | null>(null);

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const up = token("--color-up", "#2fbf71");
      const down = token("--color-down", "#ef4d4d");
      const fast = token("--color-ma-fast", "#c6e056");
      const slow = token("--color-ma-slow", "#f0a04b");
      const grid = token("--color-line", "#2a354c");
      const muted = token("--color-muted", "#8b97ad");
      const ink = token("--color-ink", "#e8edf7");
      const gold = token("--color-gold", "#e6b34d");
      const onBuy = token("--color-on-buy", "#f3fff7");
      const onSell = token("--color-on-sell", "#fff6f4");

      if (candles.length < 2) return;

      ctx.font = `600 12px "IBM Plex Mono", ui-monospace, monospace`;
      const sample = formatPrice(candles[candles.length - 1]!.c, digits);
      const gutter = Math.ceil(ctx.measureText(sample).width + 22);
      const left = 8;
      const top = 28;
      const plotW = Math.max(20, width - gutter - left);
      const plotH = Math.max(20, height - top - 12);
      const count = Math.max(24, Math.min(56, Math.floor(plotW / 8)));
      const maxShift = Math.max(0, candles.length - count);
      const clamped = Math.min(shift, maxShift);
      const end = candles.length - clamped;
      const start = Math.max(0, end - count);
      const view = candles.slice(start, end);
      if (view.length === 0) return;

      const closes = candles.map((candle) => candle.c);
      const fastLine = sma(closes, 8);
      const slowLine = sma(closes, 21);
      const slice = closes.slice(-20);
      const bandMid = slice.reduce((sum, value) => sum + value, 0) / slice.length;
      const bandVar = slice.reduce((sum, value) => sum + (value - bandMid) ** 2, 0) / slice.length;
      const bandSd = Math.sqrt(bandVar);
      const timerScale = Math.max(0.35, Math.min(1.35, Math.sqrt((expirySec || 5) / 30)));
      const guides =
        slice.length >= 20 && bandSd > 0
          ? [
              { price: bandMid + 2 * bandSd * timerScale, label: "SELL", color: down },
              { price: bandMid, label: `WAIT ${expirySec}s`, color: gold },
              { price: bandMid - 2 * bandSd * timerScale, label: "BUY", color: up },
            ]
          : [];
      const session = candles.slice(-72);
      const sessionHi = Math.max(...session.map((candle) => candle.h));
      const sessionLo = Math.min(...session.map((candle) => candle.l));

      let min = Math.min(...view.map((candle) => candle.l));
      let max = Math.max(...view.map((candle) => candle.h));
      if (showRange) {
        min = Math.min(min, sessionLo);
        max = Math.max(max, sessionHi);
      }
      for (const guide of guides) {
        min = Math.min(min, guide.price);
        max = Math.max(max, guide.price);
      }
      for (let i = start; i < end; i++) {
        const fastValue = fastLine[i];
        const slowValue = slowLine[i];
        if (showFast && fastValue != null) {
          min = Math.min(min, fastValue);
          max = Math.max(max, fastValue);
        }
        if (showSlow && slowValue != null) {
          min = Math.min(min, slowValue);
          max = Math.max(max, slowValue);
        }
      }
      const openTrades = trades.filter((trade) => !trade.result && trade.pairId === pairId).slice(0, 4);
      for (const trade of openTrades) {
        min = Math.min(min, trade.entry);
        max = Math.max(max, trade.entry);
      }
      const pad = (max - min) * 0.14 || view[view.length - 1]!.c * 0.0004;
      min -= pad;
      max += pad;
      const yOf = yScale(min, max, top, plotH);
      const slot = plotW / view.length;

      ctx.strokeStyle = grid;
      ctx.lineWidth = 1;
      ctx.font = `11px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.fillStyle = muted;
      for (let i = 0; i < 4; i++) {
        const value = max - ((max - min) * i) / 3;
        const y = yOf(value);
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + plotW, y);
        ctx.stroke();
        ctx.fillText(formatPrice(value, digits), left + plotW + 8, y + 4);
      }

      if (showRange) {
        ctx.save();
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = gold;
        ctx.globalAlpha = 0.7;
        for (const level of [sessionHi, sessionLo]) {
          const y = yOf(level);
          ctx.beginPath();
          ctx.moveTo(left, y);
          ctx.lineTo(left + plotW, y);
          ctx.stroke();
        }
        ctx.restore();
      }

      const trace = (series: Array<number | null>, color: string) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        let drawing = false;
        for (let i = 0; i < view.length; i++) {
          const value = series[start + i];
          if (value == null) {
            drawing = false;
            continue;
          }
          const x = left + slot * i + slot / 2;
          const y = yOf(value);
          if (!drawing) {
            ctx.moveTo(x, y);
            drawing = true;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };

      if (mode === "line") {
        ctx.beginPath();
        view.forEach((candle, i) => {
          const x = left + slot * i + slot / 2;
          const y = yOf(candle.c);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = fast;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        view.forEach((candle, i) => {
          const x = left + slot * i + slot / 2;
          const rising = candle.c >= candle.o;
          ctx.strokeStyle = rising ? up : down;
          ctx.fillStyle = rising ? up : down;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(x, yOf(candle.h));
          ctx.lineTo(x, yOf(candle.l));
          ctx.stroke();
          const bodyTop = yOf(Math.max(candle.o, candle.c));
          const bodyBot = yOf(Math.min(candle.o, candle.c));
          const bodyH = Math.max(1.5, bodyBot - bodyTop);
          const bodyW = Math.max(3, slot * 0.62);
          ctx.fillRect(x - bodyW / 2, bodyTop, bodyW, bodyH);
        });
      }

      if (showFast) trace(fastLine, fast);
      if (showSlow) trace(slowLine, slow);

      ctx.font = `700 10px "IBM Plex Mono", ui-monospace, monospace`;
      for (const guide of guides) {
        const y = yOf(guide.price);
        ctx.save();
        ctx.strokeStyle = guide.color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash(guide.label === "WAIT" ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + plotW, y);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = guide.color;
        ctx.fillText(guide.label, left + 6, y - 5);
      }

      const now = market.now || Date.now();
      openTrades.forEach((trade) => {
        const y = yOf(trade.entry);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = trade.side === "buy" ? up : down;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + plotW, y);
        ctx.stroke();
        ctx.restore();
        const label = `${trade.side === "buy" ? "BUY" : "SELL"} ${formatRemain(trade.expiresAt - now)}`;
        ctx.font = `600 10px "IBM Plex Mono", ui-monospace, monospace`;
        const boxW = ctx.measureText(label).width + 10;
        ctx.fillStyle = trade.side === "buy" ? up : down;
        ctx.beginPath();
        ctx.roundRect(left + 4, y - 16, boxW, 16, 4);
        ctx.fill();
        ctx.fillStyle = trade.side === "buy" ? onBuy : onSell;
        ctx.fillText(label, left + 9, y - 4);
      });

      const last = view[view.length - 1]!;
      const py = yOf(last.c);
      const rising = last.c >= last.o;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rising ? up : down;
      ctx.beginPath();
      ctx.moveTo(left, py);
      ctx.lineTo(left + plotW, py);
      ctx.stroke();
      ctx.restore();
      const label = formatPrice(last.c, digits);
      ctx.font = `600 12px "IBM Plex Mono", ui-monospace, monospace`;
      const tagW = Math.ceil(ctx.measureText(label).width + 14);
      const tagX = Math.min(left + plotW + 4, width - tagW - 2);
      ctx.fillStyle = rising ? up : down;
      ctx.beginPath();
      ctx.roundRect(tagX, py - 11, tagW, 22, 6);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.fillText(label, tagX + 7, py + 4);
    },
    [candles, digits, expirySec, market.now, mode, pairId, shift, showFast, showRange, showSlow, trades],
  );

  const ref = useCanvasPaint(draw);
  const maxShift = Math.max(0, candles.length - 24);

  return (
    <div className="absolute inset-0">
      <canvas
        ref={ref}
        aria-label="Live candlestick chart"
        className="h-full w-full touch-none"
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, shift };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const slots = Math.round(-(event.clientX - drag.current.x) / 12);
          onShift(Math.max(0, Math.min(maxShift, drag.current.shift + slots)));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      />
      <div className="pointer-events-none absolute top-2 right-36 left-3 truncate font-mono text-xs text-muted">
        {market.ready
          ? `${formatUtc8(market.now)} UTC+8 · ${frame.label} ${formatRemain(frame.multiple * CANDLE_MS - (market.now % (frame.multiple * CANDLE_MS)))}`
          : "Syncing tape"}
      </div>
    </div>
  );
}

type RsiProps = {
  pairId: string;
  period: number;
  shift: number;
};

export function RsiChart({ pairId, period, shift }: RsiProps) {
  const market = useMarket();
  const frame = frameById(useDesk((state) => state.frame));
  const candles = aggregateCandles(market.candles[pairId] ?? [], frame.multiple);

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const line = token("--color-ma-fast", "#c6e056");
      const slow = token("--color-ma-slow", "#f0a04b");
      const grid = token("--color-line", "#2a354c");
      const muted = token("--color-muted", "#8b97ad");
      if (candles.length < period + 2) return;
      const values = rsi(
        candles.map((candle) => candle.c),
        period,
      );
      const count = Math.max(24, Math.min(56, Math.floor((width - 36) / 8)));
      const end = candles.length - shift;
      const start = Math.max(0, end - count);
      const left = 8;
      const right = 28;
      const top = 8;
      const plotH = Math.max(16, height - 16);
      const plotW = Math.max(20, width - left - right);
      const yOf = (value: number) => top + ((100 - value) / 100) * plotH;

      ctx.font = `10px "IBM Plex Mono", ui-monospace, monospace`;
      for (const level of [30, 50, 70]) {
        const y = yOf(level);
        ctx.strokeStyle = grid;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + plotW, y);
        ctx.stroke();
        ctx.fillStyle = level === 50 ? muted : slow;
        ctx.fillText(String(level), left + plotW + 6, y + 3);
      }

      ctx.beginPath();
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.6;
      let drawing = false;
      const visible = end - start;
      for (let i = 0; i < visible; i++) {
        const value = values[start + i];
        if (value == null) {
          drawing = false;
          continue;
        }
        const x = left + (plotW * i) / Math.max(1, visible - 1);
        const y = yOf(value);
        if (!drawing) {
          ctx.moveTo(x, y);
          drawing = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    },
    [candles, period, shift],
  );

  const ref = useCanvasPaint(draw);
  return <canvas ref={ref} aria-label={`RSI ${period}`} className="h-16 w-full" />;
}

export function floatingPnl(trade: Trade, price: number | undefined) {
  if (trade.result) return trade.profit ?? 0;
  if (price == null || price === trade.entry) return 0;
  const winning = trade.side === "buy" ? price > trade.entry : price < trade.entry;
  return winning ? +(trade.amount * trade.payout).toFixed(2) : -trade.amount;
}

export function latestRsi(candles: Candle[], period: number) {
  if (candles.length < period + 2) return null;
  const values = rsi(
    candles.map((candle) => candle.c),
    period,
  );
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] != null) return values[i];
  }
  return null;
}
