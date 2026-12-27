import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { ALERT_DURATIONS } from "@/lib/alerts";
import { getMarket, onResolve, pairById, payoutFor, formatPrice, frameById, type FrameId } from "@/lib/market";

export type Side = "buy" | "sell";
export type Result = "win" | "loss" | "tie";
export type Panel = "classic" | "trades" | "insights";
export type Sheet = null | "pairs" | "time" | "amount" | "profile" | "menu";
export type ChartMode = "candle" | "line";

export type Trade = {
  id: string;
  pairId: string;
  side: Side;
  amount: number;
  payout: number;
  entry: number;
  exit?: number;
  openedAt: number;
  expiresAt: number;
  result?: Result;
  profit?: number;
};

export type AccountMode = "demo" | "live";

export type Signal = {
  id: string;
  side: Side;
  at: number;
  reason: string;
};

export const POCKET_OPTION_URL = "https://pocketoption.com/en/login/";

export type Flash = {
  id: string;
  tone: Result;
  text: string;
  detail?: string;
};

export const START_BALANCE = 250;
export const AMOUNTS = [1, 5, 10, 25, 50, 100];
export const EXPIRIES = [3, 5, 10, 15, 30, 60, 120, 300];
const MAX_OPEN = 8;

const memory: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

type Desk = {
  pairId: string;
  balance: number;
  amount: number;
  expirySec: number;
  trades: Trade[];
  showFast: boolean;
  showSlow: boolean;
  showRange: boolean;
  chartMode: ChartMode;
  frame: FrameId;
  accountMode: AccountMode;
  alertsOn: boolean;
  alertDurations: number[];
  notify: boolean;
  signal: Signal | null;
  quiet: boolean;
  rsiOn: boolean;
  panel: Panel;
  sheet: Sheet;
  flash: Flash | null;
  booted: boolean;
  boot: () => Promise<void>;
  setPair: (id: string) => void;
  setAmount: (amount: number) => void;
  setExpiry: (sec: number) => void;
  setPanel: (panel: Panel) => void;
  setSheet: (sheet: Sheet) => void;
  toggle: (key: "showFast" | "showSlow" | "showRange" | "quiet" | "rsiOn" | "alertsOn") => void;
  setChartMode: (mode: ChartMode) => void;
  setFrame: (frame: FrameId) => void;
  setAccountMode: (mode: AccountMode) => void;
  toggleAlertDuration: (sec: number) => void;
  setNotify: (notify: boolean) => void;
  setSignal: (signal: Signal) => void;
  clearSignal: () => void;
  place: (side: Side) => void;
  placeFor: (side: Side, expirySec: number) => void;
  resolve: (now: number, prices: Record<string, number>) => void;
  clearFlash: () => void;
  resetDemo: () => void;
};

function trim(trades: Trade[]) {
  const open = trades.filter((trade) => !trade.result);
  const closed = trades.filter((trade) => trade.result).slice(0, 40);
  return [...open, ...closed];
}

function flashFor(trades: Trade[], now: number): Flash | null {
  if (trades.length === 0) return null;
  if (trades.length === 1) {
    const trade = trades[0]!;
    const pair = pairById(trade.pairId);
    const detail =
      trade.exit == null ? undefined : `${formatPrice(trade.entry, pair.digits)} → ${formatPrice(trade.exit, pair.digits)}`;
    if (trade.result === "win") {
      return { id: trade.id, tone: "win", text: `WIN +${(trade.profit ?? 0).toFixed(2)}`, detail };
    }
    if (trade.result === "loss") {
      return { id: trade.id, tone: "loss", text: `LOSS ${(trade.profit ?? 0).toFixed(2)}`, detail };
    }
    return { id: trade.id, tone: "tie", text: "TIE · stake back", detail };
  }
  const net = trades.reduce((sum, trade) => sum + (trade.profit ?? 0), 0);
  return {
    id: `batch-${now}`,
    tone: net > 0 ? "win" : net < 0 ? "loss" : "tie",
    text: `${trades.length} closed ${net >= 0 ? "+" : ""}${net.toFixed(2)}`,
  };
}

export const useDesk = create<Desk>()(
  persist(
    (set, get) => ({
      pairId: "usdclp",
      balance: START_BALANCE,
      amount: 1,
      expirySec: 15,
      trades: [],
      showFast: true,
      showSlow: true,
      showRange: true,
      chartMode: "candle",
      frame: "s5",
      accountMode: "demo",
      alertsOn: true,
      alertDurations: [3, 5, 10],
      notify: false,
      signal: null,
      quiet: false,
      rsiOn: true,
      panel: "classic",
      sheet: null,
      flash: null,
      booted: false,
      boot: async () => {
        if (get().booted) return;
        await useDesk.persist.rehydrate();
        const state = get();
        const now = Date.now();
        let balance = Number.isFinite(state.balance) ? state.balance : START_BALANCE;
        let changed = false;
        const trades = state.trades.map((trade) => {
          if (trade.result || trade.expiresAt > now) return trade;
          changed = true;
          balance += trade.amount;
          return { ...trade, result: "tie" as const, exit: trade.entry, profit: 0 };
        });
        const amount = Number.isFinite(state.amount) ? Math.min(500, Math.max(1, Math.round(state.amount))) : 1;
        const expirySec = EXPIRIES.includes(state.expirySec) ? state.expirySec : 15;
        const alertDurations = Array.isArray(state.alertDurations)
          ? state.alertDurations.filter((sec) => (ALERT_DURATIONS as readonly number[]).includes(sec))
          : [3, 5, 10];
        set({
          balance: +Math.max(0, balance).toFixed(2),
          trades: changed ? trades : state.trades,
          amount,
          expirySec,
          pairId: pairById(state.pairId).id,
          frame: frameById(state.frame).id,
          accountMode: state.accountMode === "live" ? "live" : "demo",
          alertsOn: typeof state.alertsOn === "boolean" ? state.alertsOn : true,
          alertDurations,
          notify: state.notify === true,
          booted: true,
        });
        onResolve((ts, prices) => useDesk.getState().resolve(ts, prices));
      },
      setPair: (id) => set({ pairId: pairById(id).id, sheet: null }),
      setAmount: (amount) => set({ amount, sheet: null }),
      setExpiry: (sec) => set({ expirySec: sec, sheet: null }),
      setPanel: (panel) => set({ panel, sheet: null }),
      setSheet: (sheet) => set({ sheet }),
      toggle: (key) => set((state) => ({ [key]: !state[key] }) as Pick<Desk, typeof key>),
      setChartMode: (mode) => set({ chartMode: mode }),
      setFrame: (frame) => set({ frame }),
      setAccountMode: (mode) => set({ accountMode: mode, signal: null }),
      toggleAlertDuration: (sec) =>
        set((state) => {
          const has = state.alertDurations.includes(sec);
          const alertDurations = has
            ? state.alertDurations.filter((item) => item !== sec)
            : [...state.alertDurations, sec].sort((a, b) => a - b);
          return { alertDurations };
        }),
      setNotify: (notify) => set({ notify }),
      setSignal: (signal) => set({ signal }),
      clearSignal: () => set({ signal: null }),
      clearFlash: () => set({ flash: null }),
      resetDemo: () =>
        set({
          balance: START_BALANCE,
          trades: [],
          amount: 1,
          expirySec: 15,
          pairId: "usdclp",
          sheet: null,
          flash: { id: `reset-${Date.now()}`, tone: "tie", text: "Demo reset · 250.00" },
        }),
      place: (side) => {
        const state = get();
        if (state.accountMode === "live") {
          const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 879px)").matches;
          set({
            flash: {
              id: `live-${Date.now()}`,
              tone: "tie",
              text: "Opening your Pocket Option account",
              detail: mobile ? "On that page, tap the Start Aurea bookmark once" : "Use the Chrome extension on that tab",
            },
          });
          if (typeof window !== "undefined") {
            window.open(mobile ? "https://m.pocketoption.com/" : POCKET_OPTION_URL, "_blank", "noopener,noreferrer");
          }
          return;
        }
        const pair = pairById(state.pairId);
        const price = getMarket().prices[pair.id];
        const open = state.trades.filter((trade) => !trade.result).length;
        if (!price) {
          set({ flash: { id: `wait-${Date.now()}`, tone: "tie", text: "Tape still syncing" } });
          return;
        }
        if (state.amount > state.balance + 1e-9) {
          set({ flash: { id: `funds-${Date.now()}`, tone: "loss", text: "Not enough demo gold" } });
          return;
        }
        if (open >= MAX_OPEN) {
          set({ flash: { id: `cap-${Date.now()}`, tone: "tie", text: "8 floating trades max" } });
          return;
        }
        const now = Date.now();
        const trade: Trade = {
          id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          pairId: pair.id,
          side,
          amount: state.amount,
          payout: payoutFor(pair, state.expirySec),
          entry: price,
          openedAt: now,
          expiresAt: now + state.expirySec * 1000,
        };
        set({
          balance: +(state.balance - state.amount).toFixed(2),
          trades: trim([trade, ...state.trades]),
          signal: null,
        });
      },
      placeFor: (side, expirySec) => {
        set({ expirySec, signal: null });
        get().place(side);
      },
      resolve: (now, prices) => {
        const state = get();
        const due = state.trades.some((trade) => !trade.result && trade.expiresAt <= now);
        if (!due) return;
        let balance = state.balance;
        const settled: Trade[] = [];
        const trades = state.trades.map((trade) => {
          if (trade.result || trade.expiresAt > now) return trade;
          const exit = prices[trade.pairId] ?? trade.entry;
          let result: Result = "tie";
          let profit = 0;
          if (exit === trade.entry) {
            balance += trade.amount;
          } else {
            const called = trade.side === "buy" ? exit > trade.entry : exit < trade.entry;
            if (called) {
              profit = +(trade.amount * trade.payout).toFixed(2);
              balance += trade.amount + profit;
              result = "win";
            } else {
              profit = -trade.amount;
              result = "loss";
            }
          }
          const next = { ...trade, exit, result, profit };
          settled.push(next);
          return next;
        });
        set({
          trades,
          balance: +balance.toFixed(2),
          flash: flashFor(settled, now),
        });
      },
    }),
    {
      name: "aurea-desk",
      storage: createJSONStorage(() => (typeof window === "undefined" ? memory : localStorage)),
      skipHydration: true,
      partialize: (state) => ({
        pairId: state.pairId,
        balance: state.balance,
        amount: state.amount,
        expirySec: state.expirySec,
        trades: state.trades,
        showFast: state.showFast,
        showSlow: state.showSlow,
        showRange: state.showRange,
        chartMode: state.chartMode,
        frame: state.frame,
        accountMode: state.accountMode,
        alertsOn: state.alertsOn,
        alertDurations: state.alertDurations,
        notify: state.notify,
        quiet: state.quiet,
        rsiOn: state.rsiOn,
      }),
    },
  ),
);
