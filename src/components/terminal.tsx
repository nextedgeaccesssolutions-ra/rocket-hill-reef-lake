import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  ArrowDownToLine,
  Banknote,
  ChartCandlestick,
  ChartLine,
  ChevronDown,
  ChevronLeft,
  Clock,
  Minus,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { ALERT_DURATIONS, readSignal, readTickSignal } from "@/lib/alerts";
import { hasLiveStream, startLiveAlerts } from "@/lib/alert-socket";
import {
  AMOUNTS,
  EXPIRIES,
  POCKET_OPTION_URL,
  START_BALANCE,
  useDesk,
  type Sheet,
  type Side,
  type Trade,
} from "@/lib/desk-store";
import {
  aggregateCandles,
  compactAmount,
  formatDuration,
  formatPrice,
  formatRemain,
  formatUtc8,
  FRAMES,
  frameById,
  getMarket,
  onMarket,
  money,
  pairById,
  pairLabel,
  PAIRS,
  payoutFor,
  startMarket,
  useMarket,
} from "@/lib/market";
import { CandleChart, floatingPnl, latestRsi, RsiChart } from "@/components/charts";

function GoldMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid place-items-center rounded-full bg-gold font-mono text-xs font-semibold text-on-gold",
        className,
      )}
    >
      G
    </span>
  );
}

function Mark({ base, quote }: { base: string; quote: string }) {
  return (
    <span className="relative inline-block h-6 w-9 shrink-0">
      <span className="absolute top-0 left-0 grid size-6 place-items-center rounded-full bg-gold font-mono text-xs font-semibold text-on-gold">
        {base.slice(0, 1)}
      </span>
      <span className="absolute top-0 left-3 grid size-6 place-items-center rounded-full bg-surface-2 font-mono text-xs text-ink ring-2 ring-surface">
        {quote.slice(0, 1)}
      </span>
    </span>
  );
}

export function Terminal() {
  const boot = useDesk((state) => state.boot);
  const wide = useWide();
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [shift, setShift] = useState(0);
  const [legend, setLegend] = useState(true);
  const [rsiPeriod, setRsiPeriod] = useState<7 | 14>(7);
  const pairId = useDesk((state) => state.pairId);
  const panel = useDesk((state) => state.panel);
  const sheet = useDesk((state) => state.sheet);
  const flash = useDesk((state) => state.flash);
  const chartMode = useDesk((state) => state.chartMode);
  const showFast = useDesk((state) => state.showFast);
  const showSlow = useDesk((state) => state.showSlow);
  const showRange = useDesk((state) => state.showRange);

  useEffect(() => {
    let stop = () => {};
    let alive = true;
    void (async () => {
      await boot();
      if (!alive) return;
      stop = startMarket();
    })();
    return () => {
      alive = false;
      stop();
    };
  }, [boot]);

  useEffect(() => {
    setShift(0);
  }, [pairId]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => {
      if (useDesk.getState().flash?.id === flash.id) useDesk.getState().clearFlash();
    }, 2200);
    return () => window.clearTimeout(id);
  }, [flash]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "b" || event.key === "B") useDesk.getState().place("buy");
      if (event.key === "s" || event.key === "S") useDesk.getState().place("sell");
      if (event.key === "Escape") useDesk.getState().setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    let last = 0;
    const prices: number[] = [];
    let livePair = "";

    const raise = (side: "buy" | "sell", reason: string) => {
      const desk = useDesk.getState();
      if (!desk.alertsOn || desk.accountMode !== "demo" || desk.alertDurations.length === 0) return;
      if (desk.signal && Date.now() - desk.signal.at < 20000) return;
      if (Date.now() - last < 15000) return;
      last = Date.now();
      useDesk.getState().setSignal({
        id: `sig-${Date.now()}`,
        side,
        at: Date.now(),
        reason,
      });
      if (desk.notify && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(`Aurea demo ${side.toUpperCase()}`, {
            body: `${reason}. Practice only, not a Pocket Option order.`,
          });
        } catch {
          /* the browser can refuse a notification without a user gesture */
        }
      }
    };

    const stopMarket = onMarket(() => {
      const desk = useDesk.getState();
      if (hasLiveStream(desk.pairId)) return;
      const idea = readSignal(getMarket(), desk.pairId);
      if (idea) raise(idea.side, idea.reason);
    });

    const stopSocket = startLiveAlerts(
      () => useDesk.getState().pairId,
      (pairId, price) => {
        if (useDesk.getState().pairId !== pairId) return;
        if (pairId !== livePair) {
          livePair = pairId;
          prices.length = 0;
        }
        if (prices[prices.length - 1] === price) return;
        prices.push(price);
        if (prices.length > 40) prices.shift();
        const idea = readTickSignal(prices);
        if (idea) raise(idea.side, idea.reason);
      },
    );

    return () => {
      stopMarket();
      stopSocket();
    };
  }, []);

  return (
    <main className="vault relative min-h-dvh overflow-hidden text-ink">
      {wide && <Wallpaper />}
      <section
        className={cn(
          "relative flex w-full flex-col overflow-hidden bg-bg",
          wide && "absolute top-1/2 left-1/2 border border-line shadow-2xl",
        )}
        style={
          wide
            ? {
                width: "24rem",
                height: "min(860px, calc(100dvh - 32px))",
                borderRadius: "1.75rem",
                transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
              }
            : { height: "100dvh" }
        }
      >
        <Header
          wide={wide}
          onGripDown={(event) => {
            if (!wide) return;
            if ((event.target as HTMLElement).closest("button")) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            event.currentTarget.dataset.dragX = String(event.clientX);
            event.currentTarget.dataset.dragY = String(event.clientY);
            event.currentTarget.dataset.originX = String(pos.x);
            event.currentTarget.dataset.originY = String(pos.y);
          }}
          onGripMove={(event) => {
            const node = event.currentTarget;
            if (node.dataset.dragX == null || node.dataset.originX == null || node.dataset.originY == null) return;
            const dx = event.clientX - Number(node.dataset.dragX);
            const dy = event.clientY - Number(node.dataset.dragY);
            const maxX = window.innerWidth / 2 - 48;
            const maxY = window.innerHeight / 2 - 48;
            setPos({
              x: Math.max(-maxX, Math.min(maxX, Number(node.dataset.originX) + dx)),
              y: Math.max(-maxY, Math.min(maxY, Number(node.dataset.originY) + dy)),
            });
          }}
          onGripUp={(event) => {
            delete event.currentTarget.dataset.dragX;
          }}
        />
        <PairBar />
        <Tape />
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className={cn(
              "chart-well relative min-h-0",
              panel === "classic" ? "flex-1" : wide ? "h-52 shrink-0" : "h-44 shrink-0",
            )}
          >
            <CandleChart
              pairId={pairId}
              digits={pairById(pairId).digits}
              mode={chartMode}
              showFast={showFast}
              showSlow={showSlow}
              showRange={showRange}
              shift={shift}
              onShift={setShift}
            />
            <ChartTools
              compact={!wide}
              legend={legend}
              onToggleLegend={() => setLegend((value) => !value)}
              onLive={() => setShift(0)}
              shifted={shift > 0}
            />
            <FrameSwitch />
            {flash && <FlashBanner />}
          </div>
          {panel === "classic" ? (
            <>
              <Sentiment />
              <FloatingStrip />
              {wide && (
                <Ticket />
              )}
              <RsiBlock
                compact={!wide}
                period={rsiPeriod}
                shift={shift}
                onCycle={() => setRsiPeriod((value) => (value === 7 ? 14 : 7))}
              />
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {panel === "trades" ? <TradesPanel /> : <InsightsPanel period={rsiPeriod} />}
            </div>
          )}
        </div>
        {!wide && panel === "classic" && <Ticket />}
        <MobileAlertDock />
        <Nav wide={wide} />
        <FloatAlert />
        <SignalPopup />
        {sheet && <Sheets />}
        <p className="sr-only" aria-live="polite">
          {flash?.text ?? ""}
        </p>
      </section>
    </main>
  );
}

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 879px)");
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return narrow;
}

function MobileAlertDock() {
  const narrow = useNarrow();
  const alertsOn = useDesk((state) => state.alertsOn);
  const signal = useDesk((state) => state.signal);
  const durations = useDesk((state) => state.alertDurations);
  const expirySec = useDesk((state) => state.expirySec);
  const panel = useDesk((state) => state.panel);
  if (!narrow || !alertsOn || panel === "classic") return null;
  const chips = (durations.length > 0 ? durations : [3, 5, 10]).slice(0, 4);
  return (
    <div className="border-t border-line bg-surface px-3 py-2">
      <p className="mb-2 truncate text-xs text-muted">
        {signal ? `${signal.side === "buy" ? "BUY" : "SELL"} hint · ${signal.reason}` : "Alert"} · manual
      </p>
      <div className="mb-2 flex gap-1">
        {chips.map((sec) => (
          <button
            key={sec}
            type="button"
            className={cn(
              "h-11 flex-1 rounded-lg font-mono text-xs",
              expirySec === sec ? "bg-gold text-on-gold" : "bg-bg text-muted",
            )}
            onClick={() => useDesk.getState().setExpiry(sec)}
          >
            {sec}s
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={cn("buy-btn h-12 rounded-xl text-base font-bold", signal?.side === "buy" && "ring-2 ring-gold")}
          aria-label="Alert buy"
          onClick={() => useDesk.getState().place("buy")}
        >
          BUY
        </button>
        <button
          type="button"
          className={cn("sell-btn h-12 rounded-xl text-base font-bold", signal?.side === "sell" && "ring-2 ring-gold")}
          aria-label="Alert sell"
          onClick={() => useDesk.getState().place("sell")}
        >
          SELL
        </button>
      </div>
    </div>
  );
}

function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 880px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return wide;
}

function Wallpaper() {
  const market = useMarket();
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute -bottom-24 -right-10 size-80 rounded-full bg-gold/15 blur-3xl" />
      <div className="absolute top-1/4 -left-16 size-72 rounded-full bg-surface-2 blur-3xl" />
      <div className="absolute inset-x-0 top-10 px-10">
        <p className="text-xs tracking-widest text-gold">AUREA FLOAT</p>
        <h1 className="mt-2 max-w-xl text-4xl font-semibold text-ink">Drag the desk. The tape keeps running.</h1>
        <p className="mt-3 max-w-md text-sm text-muted">
          Practice OTC calls and puts with demo gold. Nothing here is a real order.
        </p>
        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-4">
          {PAIRS.map((pair) => (
            <div key={pair.id}>
              <div className="text-xs text-muted">{pairLabel(pair)}</div>
              <div className="font-mono text-xl text-ink">
                {formatPrice(market.prices[pair.id] ?? pair.anchor, pair.digits)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Header({
  wide,
  onGripDown,
  onGripMove,
  onGripUp,
}: {
  wide: boolean;
  onGripDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onGripMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onGripUp: (event: ReactPointerEvent<HTMLElement>) => void;
}) {
  const balance = useDesk((state) => state.balance);
  const quiet = useDesk((state) => state.quiet);
  const accountMode = useDesk((state) => state.accountMode);
  const setSheet = useDesk((state) => state.setSheet);
  return (
    <header
      className={cn("px-3 pb-2", wide ? "cursor-grab pt-3 touch-none" : "safe-top")}
      onPointerDown={onGripDown}
      onPointerMove={onGripMove}
      onPointerUp={onGripUp}
      onPointerCancel={onGripUp}
    >
      {wide && <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" />}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-ink"
          aria-label="Demo profile"
          onClick={() => setSheet("profile")}
        >
          <UserRound className="size-5" />
          <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-buy ring-2 ring-bg" />
        </button>
        {wide && (
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-muted"
            aria-pressed={quiet}
            aria-label={quiet ? "Quiet tape on" : "Quiet tape off"}
            onClick={() => useDesk.getState().toggle("quiet")}
          >
            <Moon className={cn("size-5", quiet && "fill-gold text-gold")} />
          </button>
        )}
        {wide && (
          <button
            type="button"
            className="relative grid size-11 shrink-0 place-items-center rounded-2xl bg-surface-2 text-buy-2"
            aria-label="Open highest payout pair"
            onClick={() => {
              useDesk.getState().setPair("btcusd");
              useDesk.setState({
                flash: { id: `promo-${Date.now()}`, tone: "win", text: "BTC/USD OTC pays 85%" },
              });
            }}
          >
            <Banknote className="size-5" />
            <span className="absolute -top-1 -right-1 rounded-md bg-buy px-1 py-0.5 font-mono text-xs font-semibold text-on-buy">
              85%
            </span>
          </button>
        )}
        <button
          type="button"
          className="gold-pill flex h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl px-3 text-left"
          onClick={() => setSheet("profile")}
        >
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-xs text-muted">
              <span className="truncate">Aurea Gold</span>
              <span className={accountMode === "live" ? "text-gold" : "text-buy-2"}>
                {accountMode === "live" ? "Live" : "Demo"}
              </span>
            </span>
            <span className="block font-mono text-base leading-tight text-ink">{money(balance)}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-gold" />
        </button>
        <button
          type="button"
          className="gold-btn grid size-12 shrink-0 place-items-center rounded-2xl"
          aria-label="Wallet"
          onClick={() => setSheet("profile")}
        >
          <GoldMark className="size-7" />
        </button>
      </div>
    </header>
  );
}

function PairBar() {
  const pairId = useDesk((state) => state.pairId);
  const showRange = useDesk((state) => state.showRange);
  const open = useDesk((state) => state.trades.filter((trade) => !trade.result).length);
  const pair = pairById(pairId);
  const setSheet = useDesk((state) => state.setSheet);
  return (
    <div className="flex items-center gap-2 px-3 pb-2">
      <button
        type="button"
        className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-3 text-left"
        onClick={() => setSheet("pairs")}
      >
        <Mark base={pair.base} quote={pair.quote} />
        <span className="truncate text-sm font-semibold">{pairLabel(pair)}</span>
        <ChevronDown className="ml-auto size-4 shrink-0 text-muted" />
      </button>
      <button
        type="button"
        className="grid size-11 place-items-center rounded-xl bg-surface text-muted"
        aria-label="Desk menu"
        onClick={() => setSheet("menu")}
      >
        <MoreHorizontal className="size-5" />
      </button>
      <button
        type="button"
        className="relative grid size-11 place-items-center rounded-xl bg-surface text-muted"
        aria-pressed={showRange}
        aria-label={showRange ? "Hide session range" : "Show session range"}
        onClick={() => useDesk.getState().toggle("showRange")}
      >
        <Trash2 className="size-5" />
        {open > 0 && (
          <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-buy px-1 font-mono text-xs text-on-buy">
            {open}
          </span>
        )}
      </button>
    </div>
  );
}

function ChartTools({
  compact,
  legend,
  onToggleLegend,
  onLive,
  shifted,
}: {
  compact: boolean;
  legend: boolean;
  onToggleLegend: () => void;
  onLive: () => void;
  shifted: boolean;
}) {
  const mode = useDesk((state) => state.chartMode);
  const showFast = useDesk((state) => state.showFast);
  const showSlow = useDesk((state) => state.showSlow);
  return (
    <>
      <div className="absolute top-12 left-2 z-10 flex flex-col gap-2">
        <button
          type="button"
          className="grid size-11 place-items-center rounded-xl border border-line bg-surface/90 text-gold"
          aria-label={mode === "candle" ? "Switch to line" : "Switch to candles"}
          onClick={() => useDesk.getState().setChartMode(mode === "candle" ? "line" : "candle")}
        >
          {mode === "candle" ? <ChartCandlestick className="size-5" /> : <ChartLine className="size-5" />}
        </button>
        <button
          type="button"
          className="grid size-11 place-items-center rounded-xl border border-line bg-surface/90 text-muted"
          aria-label={legend ? "Hide averages" : "Show averages"}
          onClick={onToggleLegend}
        >
          <ChevronLeft className={cn("size-5 transition-transform", !legend && "rotate-180")} />
        </button>
        <button
          type="button"
          className="grid size-11 place-items-center rounded-xl border border-line bg-surface/90 text-muted"
          aria-label="Jump to live candle"
          onClick={onLive}
        >
          <ArrowDownToLine className="size-5" />
        </button>
      </div>
      {legend && (
        <div className={cn("absolute z-10 text-xs text-ink", compact ? "bottom-2 left-2 flex gap-2" : "top-12 left-16 space-y-1")}>
          <button
            type="button"
            className={cn("flex min-h-11 items-center gap-2", !showFast && "opacity-40")}
            onClick={() => useDesk.getState().toggle("showFast")}
          >
            <span className="text-ma-fast">{compact ? "MA 8" : "Moving average 8"}</span>
          </button>
          <button
            type="button"
            className={cn("flex min-h-11 items-center gap-2", !showSlow && "opacity-40")}
            onClick={() => useDesk.getState().toggle("showSlow")}
          >
            <span className="text-ma-slow">{compact ? "MA 21" : "Moving average 21"}</span>
          </button>
        </div>
      )}
      {shifted && (
        <button
          type="button"
          className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gold px-3 py-1 font-mono text-xs text-on-gold"
          onClick={onLive}
        >
          Back to live
        </button>
      )}
    </>
  );
}

function FrameSwitch() {
  const frame = useDesk((state) => state.frame);
  return (
    <div className="absolute top-2 right-2 z-10 flex gap-1">
      {FRAMES.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.id === frame}
          className={cn(
            "h-11 min-w-11 rounded-lg px-2 font-mono text-xs",
            item.id === frame ? "bg-gold text-on-gold" : "border border-line bg-surface/90 text-muted",
          )}
          onClick={() => useDesk.getState().setFrame(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function Tape() {
  const pairId = useDesk((state) => state.pairId);
  const prints = useMarket().prints.filter((print) => print.pairId === pairId).slice(-7);
  const digits = pairById(pairId).digits;
  return (
    <div className="mb-1 flex h-6 items-center gap-3 overflow-hidden px-3 font-mono text-xs">
      {prints.length === 0 ? (
        <span className="text-muted">Waiting for prints</span>
      ) : (
        prints.map((print) => (
          <span key={print.id} className={print.up ? "text-buy-2" : "text-sell"}>
            {formatPrice(print.price, digits)}
          </span>
        ))
      )}
    </div>
  );
}

function SignalPopup() {
  const signal = useDesk((state) => state.signal);
  const alertsOn = useDesk((state) => state.alertsOn);
  const [closedId, setClosedId] = useState<string | null>(null);

  useEffect(() => {
    if (!signal || !alertsOn) return;
    const timer = window.setTimeout(() => setClosedId(signal.id), 12000);
    return () => window.clearTimeout(timer);
  }, [signal, alertsOn]);

  if (!alertsOn || !signal || closedId === signal.id) return null;
  const buy = signal.side === "buy";
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/55"
      onClick={() => setClosedId(signal.id)}
    >
      <div
        className={cn(
          "w-[min(20rem,calc(100%-2rem))] rounded-3xl border-2 bg-surface px-5 py-6 text-center shadow-2xl",
          buy ? "border-buy" : "border-sell",
        )}
        role="alertdialog"
        aria-label={buy ? "BUY" : "SELL"}
        onClick={(event) => event.stopPropagation()}
      >
        <p className={cn("text-5xl font-black tracking-wide", buy ? "text-buy-2" : "text-sell")}>
          {buy ? "BUY" : "SELL"}
        </p>
        <p className="mt-2 text-sm text-muted">{signal.reason}. Not a click. You still press the button.</p>
        <button
          type="button"
          className="mt-4 h-10 w-full rounded-xl bg-surface-2 text-sm font-bold"
          onClick={() => setClosedId(signal.id)}
        >
          Close
        </button>
      </div>
    </div>
  );
}

function FlashBanner() {
  const flash = useDesk((state) => state.flash);
  if (!flash) return null;
  return (
    <div
      className={cn(
        "flash-in pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2 px-4 py-2 text-center font-mono text-sm",
        flash.detail ? "min-w-40 rounded-2xl" : "rounded-full",
        flash.tone === "win" && "bg-buy text-on-buy",
        flash.tone === "loss" && "bg-sell text-on-sell",
        flash.tone === "tie" && "bg-surface-2 text-ink",
      )}
    >
      <div>{flash.text}</div>
      {flash.detail && <div className="mt-0.5 text-xs opacity-90">{flash.detail}</div>}
    </div>
  );
}

function FloatAlert() {
  const signal = useDesk((state) => state.signal);
  const alertsOn = useDesk((state) => state.alertsOn);
  const durations = useDesk((state) => state.alertDurations);
  const expirySec = useDesk((state) => state.expirySec);
  const narrow = useNarrow();
  const [open, setOpen] = useState(true);
  const [spot, setSpot] = useState({ x: 16, y: 112 });
  const pipRef = useRef<Window | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (signal) setOpen(true);
  }, [signal]);

  useEffect(() => {
    const pip = pipRef.current;
    if (!pip || pip.closed) return;
    paintAlertWindow(pip);
  }, [signal, durations, alertsOn]);

  if (narrow || !alertsOn) return null;
  const chips = durations.length > 0 ? durations : [5];
  const hot = signal != null;

  const onGripDown = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("[data-nodrag]")) return;
    const shell = event.currentTarget.parentElement;
    const bounds = shell?.parentElement?.getBoundingClientRect();
    if (!shell || !bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX - spot.x, y: event.clientY - spot.y, moved: false };
    shell.dataset.w = String(shell.offsetWidth);
    shell.dataset.h = String(shell.offsetHeight);
    shell.dataset.bw = String(bounds.width);
    shell.dataset.bh = String(bounds.height);
  };
  const onGripMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = drag.current;
    const shell = event.currentTarget.parentElement;
    if (!current || !shell) return;
    if (Math.abs(event.movementX) + Math.abs(event.movementY) > 0) current.moved = true;
    const width = Number(shell.dataset.w ?? 160);
    const height = Number(shell.dataset.h ?? 44);
    const maxX = Math.max(8, Number(shell.dataset.bw ?? 320) - width - 8);
    const maxY = Math.max(8, Number(shell.dataset.bh ?? 640) - height - 8);
    setSpot({
      x: Math.max(8, Math.min(maxX, event.clientX - current.x)),
      y: Math.max(8, Math.min(maxY, event.clientY - current.y)),
    });
  };
  const onGripUp = () => {
    if (drag.current && !drag.current.moved) setOpen((value) => !value);
    drag.current = null;
  };

  return (
    <div
      className={cn(
        "absolute z-20 rounded-2xl shadow-2xl",
        hot ? (signal.side === "buy" ? "bg-buy text-on-buy" : "bg-sell text-on-sell") : "border border-line bg-surface text-ink",
        open ? "w-56" : "w-auto",
      )}
      style={{ left: spot.x, top: spot.y }}
    >
      <div
        className="flex cursor-grab touch-none items-center gap-2 px-3 py-2"
        onPointerDown={onGripDown}
        onPointerMove={onGripMove}
        onPointerUp={onGripUp}
        onPointerCancel={onGripUp}
      >
        <span className="min-w-0 flex-1 truncate text-sm font-bold">
          {signal ? `${signal.side === "buy" ? "BUY" : "SELL"} alert` : "Alert"}
        </span>
        <button
          type="button"
          data-nodrag
          className="text-xs underline"
          onClick={() => void popAlert(pipRef)}
        >
          Top
        </button>
      </div>
      {open && (
        <div className="px-3 pb-3">
          <p className="text-xs opacity-90">
            {signal ? `${signal.reason}. ` : "Watching. "}
            Ikaw ang pipindot.
          </p>
          <div className="mt-2 flex gap-1">
            {chips.map((sec) => (
              <button
                key={sec}
                type="button"
                data-nodrag
                className={cn(
                  "h-11 flex-1 rounded-lg font-mono text-xs",
                  expirySec === sec ? "bg-gold text-on-gold" : "bg-bg/25",
                )}
                onClick={() => useDesk.getState().setExpiry(sec)}
              >
                {sec}s
              </button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <button
              type="button"
              data-nodrag
              className={cn("buy-btn h-10 rounded-lg text-sm font-bold", signal?.side === "buy" && "ring-2 ring-gold")}
              onClick={() => useDesk.getState().place("buy")}
            >
              BUY
            </button>
            <button
              type="button"
              data-nodrag
              className={cn("sell-btn h-10 rounded-lg text-sm font-bold", signal?.side === "sell" && "ring-2 ring-gold")}
              onClick={() => useDesk.getState().place("sell")}
            >
              SELL
            </button>
          </div>
          {signal && (
            <button
              type="button"
              data-nodrag
              className="mt-2 text-xs underline"
              onClick={() => useDesk.getState().clearSignal()}
            >
              Dismiss
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function popAlert(pipRef: { current: Window | null }) {
  const host = window as Window & {
    documentPictureInPicture?: {
      requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
    };
  };
  if (!host.documentPictureInPicture) {
    useDesk.setState({
      flash: {
        id: `pip-${Date.now()}`,
        tone: "tie",
        text: "On-top float needs desktop Chrome",
        detail: "On a phone, use split screen. It cannot cover Pocket Option.",
      },
    });
    return;
  }
  void host.documentPictureInPicture.requestWindow({ width: 300, height: 188 }).then((pip) => {
    pipRef.current = pip;
    paintAlertWindow(pip);
    pip.addEventListener("pagehide", () => {
      pipRef.current = null;
    });
  });
}

function paintAlertWindow(pip: Window) {
  const doc = pip.document;
  const desk = useDesk.getState();
  const read = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!doc.getElementById("aurea-style")) {
    doc.title = "Aurea alert";
    const style = doc.createElement("style");
    style.id = "aurea-style";
    style.textContent = `
      body { margin: 0; background: ${read("--color-bg")}; color: ${read("--color-ink")}; font-family: system-ui, sans-serif; }
      .card { padding: 12px; }
      h1 { margin: 0; font-size: 16px; }
      p { margin: 4px 0 0; font-size: 12px; color: ${read("--color-muted")}; }
      .row { display: flex; gap: 6px; margin-top: 10px; }
      button { flex: 1; height: 36px; border: 0; border-radius: 10px; font: inherit; }
      .buy { background: ${read("--color-buy")}; color: ${read("--color-on-buy")}; }
      .sell { background: ${read("--color-sell")}; color: ${read("--color-on-sell")}; }
      .ghost { background: ${read("--color-surface-2")}; color: ${read("--color-ink")}; }
    `;
    doc.head.appendChild(style);
  }
  const signal = desk.alertsOn ? desk.signal : null;
  doc.body.innerHTML = `
    <div class="card">
      <h1 class="${signal?.side ?? ""}">${signal ? `${signal.side === "buy" ? "BUY" : "SELL"} alert` : "Alert"}</h1>
      <p>${signal ? `${signal.reason}. Demo only.` : "Watching. Ikaw ang pipindot."}</p>
      <div class="row">
        <button class="buy" data-place="buy">BUY</button>
        <button class="sell" data-place="sell">SELL</button>
      </div>
    </div>
  `;
  doc.querySelectorAll<HTMLButtonElement>("[data-place]").forEach((button) => {
    button.addEventListener("click", () => {
      const picked = button.dataset.place === "sell" ? "sell" : "buy";
      useDesk.getState().place(picked);
    });
  });
}

function Sentiment() {
  const market = useMarket();
  const buyers = Math.round(market.sentiment * 100);
  const sellers = 100 - buyers;
  return (
    <div className="mx-3 mb-2 flex h-6 overflow-hidden rounded-full">
      <div className="relative bg-buy" style={{ width: `${buyers}%` }}>
        <span className="absolute top-1/2 left-2 -translate-y-1/2 font-mono text-xs text-on-buy">{buyers}%</span>
      </div>
      <div className="w-0.5 bg-bg" />
      <div className="relative flex-1 bg-sell">
        <span className="absolute top-1/2 right-2 -translate-y-1/2 font-mono text-xs text-on-sell">{sellers}%</span>
      </div>
    </div>
  );
}

function FloatingStrip() {
  const market = useMarket();
  const trades = useDesk((state) => state.trades);
  const quiet = useDesk((state) => state.quiet);
  const open = trades.filter((trade) => !trade.result);
  if (open.length === 0 || quiet) return null;
  const net = open.reduce((sum, trade) => sum + floatingPnl(trade, market.prices[trade.pairId]), 0);
  return (
    <button
      type="button"
      className="mx-3 mb-2 flex h-9 items-center justify-between rounded-xl bg-surface-2 px-3 text-xs"
      onClick={() => useDesk.getState().setPanel("trades")}
    >
      <span className="text-muted">{open.length} floating</span>
      <span className={cn("font-mono", net >= 0 ? "text-buy-2" : "text-sell")}>
        {net >= 0 ? "+" : ""}
        {net.toFixed(2)}
      </span>
    </button>
  );
}

function Ticket() {
  const pairId = useDesk((state) => state.pairId);
  const amount = useDesk((state) => state.amount);
  const expirySec = useDesk((state) => state.expirySec);
  const balance = useDesk((state) => state.balance);
  const accountMode = useDesk((state) => state.accountMode);
  const market = useMarket();
  const pair = pairById(pairId);
  const payout = payoutFor(pair, expirySec);
  const broke = amount > balance;
  const live = accountMode === "live";
  const pct = `${Math.round(payout * 100)}%`;
  const place = (side: Side) => useDesk.getState().place(side);
  const nudge = (dir: number) => {
    const cap = Math.max(1, Math.min(500, Math.floor(balance)));
    useDesk.setState({ amount: Math.min(cap, Math.max(1, amount + dir)) });
  };
  return (
    <div className="mx-3 mb-2 rounded-2xl border border-line bg-surface p-3">
      <div className="mb-2 flex gap-1">
        {[3, 5, 10].map((sec) => (
          <button
            key={sec}
            type="button"
            className={cn(
              "h-11 flex-1 rounded-lg font-mono text-sm",
              expirySec === sec ? "bg-gold text-on-gold" : "bg-bg text-muted",
            )}
            onClick={() => useDesk.getState().setExpiry(sec)}
          >
            {sec}s
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="mb-1 block text-xs text-muted">Time</span>
          <button
            type="button"
            className="flex h-12 w-full items-center justify-between rounded-xl border border-line bg-bg px-3 font-mono text-base"
            onClick={() => useDesk.getState().setSheet("time")}
          >
            {formatDuration(expirySec)}
            <Clock className="size-4 text-muted" />
          </button>
        </div>
        <div>
          <span className="mb-1 block text-xs text-muted">Amount</span>
          <div className="flex h-12 items-center rounded-xl border border-line bg-bg">
            <button
              type="button"
              className="grid h-12 w-12 place-items-center text-muted"
              aria-label="Decrease amount"
              onClick={() => nudge(-1)}
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              className="h-12 min-w-0 flex-1 font-mono text-base"
              onClick={() => useDesk.getState().setSheet("amount")}
            >
              {compactAmount(amount)}
            </button>
            <button
              type="button"
              className="grid h-12 w-12 place-items-center text-muted"
              aria-label="Increase amount"
              onClick={() => nudge(1)}
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="buy-btn flex h-16 flex-col items-center justify-center rounded-xl"
          disabled={broke || !market.ready}
          onClick={() => place("buy")}
        >
          <span className="text-base font-bold tracking-wide">BUY</span>
          <span className="font-mono text-sm">{pct}</span>
        </button>
        <button
          type="button"
          className="sell-btn flex h-16 flex-col items-center justify-center rounded-xl"
          disabled={broke || !market.ready}
          onClick={() => place("sell")}
        >
          <span className="text-base font-bold tracking-wide">SELL</span>
          <span className="font-mono text-sm">{pct}</span>
        </button>
      </div>
      <p className={cn("mt-2 text-center font-mono text-xs", broke && !live ? "text-sell" : "text-muted")}>
        {live
          ? "Live opens Pocket Option. Walang order na ipinapadala dito."
          : broke
            ? "Not enough demo gold"
            : `Win pays +${money(amount * payout)}`}
      </p>
    </div>
  );
}

function RsiBlock({
  compact,
  period,
  shift,
  onCycle,
}: {
  compact: boolean;
  period: 7 | 14;
  shift: number;
  onCycle: () => void;
}) {
  const pairId = useDesk((state) => state.pairId);
  const market = useMarket();
  const frame = frameById(useDesk((state) => state.frame));
  const value = latestRsi(aggregateCandles(market.candles[pairId] ?? [], frame.multiple), period);
  const rsiOn = useDesk((state) => state.rsiOn);
  if (!rsiOn) return null;
  return (
    <div className="border-t border-line px-3 py-1">
      <div className="flex items-center gap-2 text-xs">
        <button type="button" className="grid size-11 place-items-center text-muted" aria-label="Hide RSI" onClick={() => useDesk.getState().toggle("rsiOn")}>
          <ChevronDown className="size-5" />
        </button>
        <span className="font-medium">RSI {period}</span>
        <button type="button" className="grid size-11 place-items-center" aria-label="Cycle RSI period" onClick={onCycle}>
          <Pencil className="size-4 text-muted" />
        </button>
        <span className="ml-auto font-mono text-ma-fast">{value == null ? "—" : value.toFixed(1)}</span>
      </div>
      {!compact && <RsiChart pairId={pairId} period={period} shift={shift} />}
    </div>
  );
}

function Nav({ wide }: { wide: boolean }) {
  const panel = useDesk((state) => state.panel);
  const open = useDesk((state) => state.trades.filter((trade) => !trade.result).length);
  const setPanel = useDesk((state) => state.setPanel);
  return (
    <nav className={cn("mt-auto grid grid-cols-3 border-t border-line px-2 pt-1", wide ? "pb-3" : "safe-bottom")}>
      <NavButton
        active={panel === "trades"}
        label="Trades"
        badge={open}
        onClick={() => setPanel("trades")}
        icon={<ChartCandlestick className="size-5" />}
      />
      <NavButton
        active={panel === "insights"}
        label="Insights"
        onClick={() => setPanel("insights")}
        icon={<Sparkles className="size-5" />}
      />
      <button type="button" className="flex items-center justify-center py-1" onClick={() => setPanel("classic")}>
        <span
          className={cn(
            "flex items-center gap-1 rounded-2xl px-2 py-2 text-xs whitespace-nowrap",
            panel === "classic" ? "mode-pill bg-surface text-ink" : "text-muted",
          )}
        >
          <ChartLine className="size-4" />
          {wide ? "Classic mode" : "Classic"}
        </span>
      </button>
    </nav>
  );
}

function NavButton({
  active,
  label,
  onClick,
  icon,
  badge,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  icon: ReactNode;
  badge?: number;
}) {
  return (
    <button
      type="button"
      className={cn("relative flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs", active ? "text-gold" : "text-muted")}
      onClick={onClick}
    >
      {icon}
      {label}
      {!!badge && (
        <span className="absolute top-1 right-6 grid min-w-4 place-items-center rounded-full bg-buy px-1 font-mono text-xs text-on-buy">
          {badge}
        </span>
      )}
    </button>
  );
}

function TradesPanel() {
  const market = useMarket();
  const trades = useDesk((state) => state.trades);
  const open = trades.filter((trade) => !trade.result);
  const closed = trades.filter((trade) => trade.result);
  const net = open.reduce((sum, trade) => sum + floatingPnl(trade, market.prices[trade.pairId]), 0);
  return (
    <div className="space-y-4 px-3 py-3">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-base font-semibold">Floating</h2>
          <p className="text-xs text-muted">Open calls and puts. They close on their own.</p>
        </div>
        <p className={cn("font-mono text-sm", net >= 0 ? "text-buy-2" : "text-sell")}>
          {net >= 0 ? "+" : ""}
          {net.toFixed(2)}
        </p>
      </div>
      {open.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
          Wala pang floating trade. BUY kung tataas, SELL kung bababa.
        </p>
      ) : (
        <ul className="space-y-2">
          {open.map((trade) => (
            <TradeRow key={trade.id} trade={trade} now={market.now} price={market.prices[trade.pairId]} />
          ))}
        </ul>
      )}
      <h2 className="text-base font-semibold">Settled</h2>
      {closed.length === 0 ? (
        <p className="text-sm text-muted">Closed trades land here.</p>
      ) : (
        <ul className="space-y-2">
          {closed.map((trade) => (
            <TradeRow key={trade.id} trade={trade} now={market.now} price={market.prices[trade.pairId]} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TradeRow({ trade, now, price }: { trade: Trade; now: number; price: number | undefined }) {
  const pair = pairById(trade.pairId);
  const pnl = floatingPnl(trade, price);
  const live = trade.result ? trade.exit : price;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2">
      <span
        className={cn(
          "grid h-10 w-14 shrink-0 place-items-center rounded-xl font-mono text-xs font-semibold",
          trade.side === "buy" ? "bg-buy text-on-buy" : "bg-sell text-on-sell",
        )}
      >
        {trade.side === "buy" ? "BUY" : "SELL"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{pairLabel(pair)}</span>
        <span className="font-mono text-xs text-muted">
          {formatPrice(trade.entry, pair.digits)}
          {live != null ? ` → ${formatPrice(live, pair.digits)}` : ""}
        </span>
      </span>
      <span className="text-right">
        <span className={cn("block font-mono text-sm", pnl > 0 ? "text-buy-2" : pnl < 0 ? "text-sell" : "text-muted")}>
          {pnl > 0 ? "+" : ""}
          {pnl.toFixed(2)}
        </span>
        <span className="font-mono text-xs text-muted">
          {trade.result ? trade.result.toUpperCase() : formatRemain(trade.expiresAt - (now || Date.now()))}
        </span>
      </span>
    </li>
  );
}

function InsightsPanel({ period }: { period: number }) {
  const market = useMarket();
  const trades = useDesk((state) => state.trades);
  const pairId = useDesk((state) => state.pairId);
  const pair = pairById(pairId);
  const candles = aggregateCandles(market.candles[pair.id] ?? [], frameById(useDesk((state) => state.frame)).multiple);
  const expirySec = useDesk((state) => state.expirySec);
  const payout = payoutFor(pair, expirySec);
  const closed = trades.filter((trade) => trade.result && trade.result !== "tie");
  const wins = closed.filter((trade) => trade.result === "win").length;
  const rate = closed.length ? Math.round((wins / closed.length) * 100) : 0;
  const net = trades.reduce((sum, trade) => sum + (trade.result ? (trade.profit ?? 0) : 0), 0);
  const openNet = trades
    .filter((trade) => !trade.result)
    .reduce((sum, trade) => sum + floatingPnl(trade, market.prices[trade.pairId]), 0);
  const reading = latestRsi(candles, period);
  const mood = reading == null ? "Waiting" : reading > 70 ? "Stretched up" : reading < 30 ? "Stretched down" : "Mid range";
  return (
    <div className="space-y-3 px-3 py-3">
      <div className="rounded-2xl border border-gold/40 bg-surface px-3 py-3">
        <p className="text-sm font-semibold text-gold">Demo only</p>
        <p className="mt-1 text-sm text-muted">
          Practice lang ito. Demo gold — hindi totoong pera, walang deposit, walang payout sa labas ng desk.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Hit rate" value={closed.length ? `${rate}%` : "—"} />
        <Stat label="Net" value={`${net >= 0 ? "+" : ""}${net.toFixed(2)}`} />
        <Stat label="Floating" value={`${openNet >= 0 ? "+" : ""}${openNet.toFixed(2)}`} />
      </div>
      <div className="rounded-2xl bg-surface px-3 py-3">
        <p className="text-xs text-muted">
          {pairLabel(pair)} · {formatUtc8(market.now)} UTC+8
        </p>
        <p className="mt-1 font-mono text-2xl">{formatPrice(market.prices[pair.id] ?? pair.anchor, pair.digits)}</p>
        <p className="mt-1 text-sm text-muted">
          RSI {period} is {reading == null ? "warming up" : reading.toFixed(1)} — {mood}. Demo payout{" "}
          {Math.round(payout * 100)}%.
        </p>
      </div>
      <div className="space-y-2">
        {PAIRS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left",
              item.id === pair.id ? "bg-surface-2" : "bg-surface",
            )}
            onClick={() => useDesk.getState().setPair(item.id)}
          >
            <Mark base={item.base} quote={item.quote} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm">{pairLabel(item)}</span>
              <span className="font-mono text-xs text-muted">
                {formatPrice(market.prices[item.id] ?? item.anchor, item.digits)}
              </span>
            </span>
            <span className="font-mono text-sm text-gold">{Math.round(item.payout * 100)}%</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface px-2 py-2 text-center">
      <div className="text-xs text-muted">{label}</div>
      <div className="font-mono text-sm text-ink">{value}</div>
    </div>
  );
}

function Sheets() {
  const sheet = useDesk((state) => state.sheet);
  const close = () => useDesk.getState().setSheet(null);
  if (!sheet) return null;
  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-end bg-bg/70">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={close} />
      <div className="sheet-panel sheet-in relative z-10 overflow-y-auto rounded-t-3xl border border-line bg-surface px-4 pt-3">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">{sheetTitle(sheet)}</h2>
          <button
            type="button"
            className="grid size-12 place-items-center rounded-full bg-surface-2 text-muted"
            aria-label="Close sheet"
            onClick={close}
          >
            <X className="size-4" />
          </button>
        </div>
        {sheet === "pairs" && <PairSheet />}
        {sheet === "time" && <TimeSheet />}
        {sheet === "amount" && <AmountSheet />}
        {sheet === "profile" && <ProfileSheet />}
        {sheet === "menu" && <MenuSheet />}
      </div>
    </div>
  );
}

function sheetTitle(sheet: Sheet) {
  if (sheet === "pairs") return "Pairs";
  if (sheet === "time") return "Expiry";
  if (sheet === "amount") return "Amount";
  if (sheet === "profile") return "Demo wallet";
  return "Desk";
}

function PairSheet() {
  const market = useMarket();
  const pairId = useDesk((state) => state.pairId);
  return (
    <div className="space-y-2">
      {PAIRS.map((pair) => (
        <button
          key={pair.id}
          type="button"
          className={cn(
            "flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left",
            pair.id === pairId ? "bg-bg ring-1 ring-gold" : "bg-bg",
          )}
          onClick={() => useDesk.getState().setPair(pair.id)}
        >
          <Mark base={pair.base} quote={pair.quote} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{pairLabel(pair)}</span>
            <span className="font-mono text-xs text-muted">{Math.round(pair.payout * 100)}% payout</span>
          </span>
          <span className="font-mono text-sm">{formatPrice(market.prices[pair.id] ?? pair.anchor, pair.digits)}</span>
        </button>
      ))}
    </div>
  );
}

function TimeSheet() {
  const expirySec = useDesk((state) => state.expirySec);
  const pair = pairById(useDesk((state) => state.pairId));
  return (
    <div className="grid grid-cols-2 gap-2">
      {EXPIRIES.map((sec) => (
        <button
          key={sec}
          type="button"
          className={cn(
            "flex h-14 flex-col items-center justify-center rounded-2xl font-mono",
            sec === expirySec ? "bg-gold text-on-gold" : "bg-bg text-ink",
          )}
          onClick={() => useDesk.getState().setExpiry(sec)}
        >
          <span className="text-base">{formatDuration(sec)}</span>
          <span className="text-xs opacity-80">{Math.round(payoutFor(pair, sec) * 100)}%</span>
        </button>
      ))}
      <p className="col-span-2 pt-2 text-center text-xs text-muted">
        Mas mahaba ang expiry, mas mataas ang demo payout. Kusang nagsasara ang trade.
      </p>
    </div>
  );
}

function AmountSheet() {
  const amount = useDesk((state) => state.amount);
  const balance = useDesk((state) => state.balance);
  return (
    <div className="grid grid-cols-3 gap-2">
      {AMOUNTS.map((value) => (
        <button
          key={value}
          type="button"
          disabled={value > balance}
          className={cn(
            "flex h-14 flex-col items-center justify-center rounded-2xl font-mono",
            value === amount ? "bg-gold text-on-gold" : "bg-bg text-ink",
          )}
          onClick={() => useDesk.getState().setAmount(value)}
        >
          <span className="text-base">{value}</span>
          <span className="text-xs opacity-70">gold</span>
        </button>
      ))}
    </div>
  );
}

function ProfileSheet() {
  const balance = useDesk((state) => state.balance);
  const trades = useDesk((state) => state.trades);
  const wins = trades.filter((trade) => trade.result === "win").length;
  const losses = trades.filter((trade) => trade.result === "loss").length;
  const net = trades.reduce((sum, trade) => sum + (trade.result ? (trade.profit ?? 0) : 0), 0);
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-bg px-3 py-4 text-center">
        <p className="text-xs text-muted">Aurea Gold · Demo</p>
        <p className="mt-1 font-mono text-3xl">{money(balance)}</p>
        <p className="mt-1 text-xs text-muted">
          {wins}W · {losses}L · net {net >= 0 ? "+" : ""}
          {net.toFixed(2)}
        </p>
      </div>
      <button
        type="button"
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 text-sm"
        onClick={() => useDesk.getState().resetDemo()}
      >
        <RotateCcw className="size-4" />
        Reset demo to {money(START_BALANCE)}
      </button>
      <p className="text-center text-xs text-muted">
        Practice lang. Hindi ito broker, wallet, o totoong gold. Bagsak o panalo, demo numbers lang.
      </p>
    </div>
  );
}

function MenuSheet() {
  const quiet = useDesk((state) => state.quiet);
  const rsiOn = useDesk((state) => state.rsiOn);
  const showRange = useDesk((state) => state.showRange);
  const mode = useDesk((state) => state.chartMode);
  const accountMode = useDesk((state) => state.accountMode);
  const alertsOn = useDesk((state) => state.alertsOn);
  const alertDurations = useDesk((state) => state.alertDurations);
  const notify = useDesk((state) => state.notify);
  const [installReady, setInstallReady] = useState(false);
  const promptRef = useRef<null | { prompt: () => Promise<void> }>(null);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      promptRef.current = event as Event & { prompt: () => Promise<void> };
      setInstallReady(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={cn(
            "h-12 rounded-2xl text-sm font-semibold",
            accountMode === "demo" ? "bg-gold text-on-gold" : "bg-bg text-muted",
          )}
          onClick={() => useDesk.getState().setAccountMode("demo")}
        >
          Demo
        </button>
        <button
          type="button"
          className={cn(
            "h-12 rounded-2xl text-sm font-semibold",
            accountMode === "live" ? "bg-gold text-on-gold" : "bg-bg text-muted",
          )}
          onClick={() => useDesk.getState().setAccountMode("live")}
        >
          Live
        </button>
      </div>
      <p className="text-xs text-muted">
        Demo gold stays in Aurea. Live does not log in to Pocket Option and does not send orders —{" "}
        <a className="text-gold underline" href={POCKET_OPTION_URL} target="_blank" rel="noreferrer">
          open their site
        </a>
        .
      </p>
      <div className="rounded-2xl bg-bg px-3 py-3">
        <div className="flex items-center justify-between">
          <span className="text-sm">{alertsOn ? "Alerts on" : "Alerts off"}</span>
          <button
            type="button"
            className={cn("h-11 rounded-lg px-3 text-xs", alertsOn ? "bg-gold text-on-gold" : "bg-surface-2 text-muted")}
            onClick={() => useDesk.getState().toggle("alertsOn")}
          >
            {alertsOn ? "On" : "Off"}
          </button>
        </div>
        <p className="mt-1 text-xs text-muted">
          The alert floats on this desk. Drag it. Top pops it above other windows in desktop Chrome. It cannot cover Pocket Option.
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          {ALERT_DURATIONS.map((sec) => {
            const on = alertDurations.includes(sec);
            return (
              <button
                key={sec}
                type="button"
                aria-pressed={on}
                className={cn(
                  "h-11 rounded-lg px-3 font-mono text-xs",
                  on ? "bg-gold text-on-gold" : "bg-surface-2 text-muted",
                )}
                onClick={() => useDesk.getState().toggleAlertDuration(sec)}
              >
                {sec}s
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="mt-2 text-xs text-gold underline"
          onClick={() => {
            if (typeof Notification === "undefined") {
              useDesk.setState({
                flash: { id: `note-${Date.now()}`, tone: "tie", text: "No notification support here" },
              });
              return;
            }
            void Notification.requestPermission().then((permission) => {
              useDesk.getState().setNotify(permission === "granted");
            });
          }}
        >
          {notify ? "Phone alerts on" : "Allow phone alerts"}
        </button>
      </div>
      <div className="rounded-2xl bg-bg px-3 py-3 text-sm">
        <p className="font-medium">Phone and Chrome</p>
        <p className="mt-1 text-xs text-muted">
          Phone: add Aurea to the home screen. Chrome: download the extension, then Load unpacked.
        </p>
        <div className="mt-2 flex gap-2">
          {installReady ? (
            <button
              type="button"
              className="h-10 flex-1 rounded-xl bg-gold text-xs font-semibold text-on-gold"
              onClick={() => {
                void promptRef.current?.prompt();
                setInstallReady(false);
              }}
            >
              Install app
            </button>
          ) : (
            <a
              className="grid h-10 flex-1 place-items-center rounded-xl bg-surface-2 text-xs"
              href="/?install=1"
            >
              Phone install
            </a>
          )}
          <a
            className="grid h-10 flex-1 place-items-center rounded-xl bg-gold text-xs font-semibold text-on-gold"
            href="/pocket.html"
          >
            Pocket on phone
          </a>
        </div>
        <button
          type="button"
          className="mt-2 text-xs text-gold underline"
          onClick={() => {
            const link = window.location.href.split("#")[0];
            void navigator.clipboard?.writeText(link);
            useDesk.setState({
              flash: { id: `link-${Date.now()}`, tone: "tie", text: "Aurea link copied" },
            });
          }}
        >
          Copy Aurea link for the extension
        </button>
        <p className="mt-1 text-xs text-muted">
          Desktop Chrome: the extension is 1.14.0. Groq answers on the faster model, and the card shows how many milliseconds it took.
        </p>
        <a className="mt-2 inline-block text-xs text-gold underline" href="/Aurea-Desk-1.14.0.zip" download>
          Download 1.14.0
        </a>
      </div>
      <MenuRow
        label={mode === "candle" ? "Candles" : "Line"}
        hint="Chart style"
        onClick={() => useDesk.getState().setChartMode(mode === "candle" ? "line" : "candle")}
      />
      <MenuRow label={quiet ? "Quiet on" : "Quiet off"} hint="Hides the floating strip" onClick={() => useDesk.getState().toggle("quiet")} />
      <MenuRow label={rsiOn ? "RSI on" : "RSI off"} hint="Oscillator under the ticket" onClick={() => useDesk.getState().toggle("rsiOn")} />
      <MenuRow
        label={showRange ? "Range on" : "Range off"}
        hint="Session high and low"
        onClick={() => useDesk.getState().toggle("showRange")}
      />
      <p className="px-1 text-xs text-muted">
        Keys: B buy, S sell. On a wide screen, drag the top of the desk.
      </p>
    </div>
  );
}

function MenuRow({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" className="flex w-full items-center justify-between rounded-2xl bg-bg px-3 py-3 text-left" onClick={onClick}>
      <span>
        <span className="block text-sm">{label}</span>
        <span className="text-xs text-muted">{hint}</span>
      </span>
      <ChevronDown className="size-4 -rotate-90 text-muted" />
    </button>
  );
}
