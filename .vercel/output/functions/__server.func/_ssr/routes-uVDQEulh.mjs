import { r as __toESM } from "../_runtime.mjs";
import { Wt as require_react, y as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { _ as Banknote, a as Sparkles, c as Pencil, d as Ellipsis, f as Clock, g as ChartCandlestick, h as ChartLine, i as Trash2, l as Moon, m as ChevronDown, n as UserRound, o as RotateCcw, p as ChevronLeft, s as Plus, t as X, u as Minus, v as ArrowDownToLine } from "../_libs/lucide-react.mjs";
import { t as clsx } from "../_libs/clsx.mjs";
import { t as twMerge } from "../_libs/tailwind-merge.mjs";
import { n as persist, r as create, t as createJSONStorage } from "../_libs/zustand.mjs";
// node_modules/.nitro/vite/services/ssr/assets/routes-uVDQEulh.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function cn(...inputs) {
	return twMerge(clsx(inputs));
}
var CANDLE_MS = 5e3;
var FRAMES = [
	{
		id: "s5",
		label: "S5",
		multiple: 1
	},
	{
		id: "s15",
		label: "S15",
		multiple: 3
	},
	{
		id: "m1",
		label: "M1",
		multiple: 12
	}
];
function frameById(id) {
	return FRAMES.find((frame) => frame.id === id) ?? FRAMES[0];
}
function aggregateCandles(candles, multiple) {
	if (multiple <= 1 || candles.length === 0) return candles;
	const span = CANDLE_MS * multiple;
	const groups = /* @__PURE__ */ new Map();
	for (const candle of candles) {
		const key = Math.floor(candle.t / span) * span;
		const list = groups.get(key);
		if (list) list.push(candle);
		else groups.set(key, [candle]);
	}
	return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([t, slice]) => ({
		t,
		o: slice[0].o,
		h: Math.max(...slice.map((candle) => candle.h)),
		l: Math.min(...slice.map((candle) => candle.l)),
		c: slice[slice.length - 1].c
	}));
}
function payoutFor(pair, expirySec) {
	const bump = expirySec <= 3 ? -.08 : expirySec <= 5 ? -.06 : expirySec <= 10 ? -.03 : expirySec <= 15 ? 0 : expirySec <= 30 ? .03 : expirySec <= 60 ? .05 : expirySec <= 120 ? .07 : .09;
	return Math.round(Math.min(.92, Math.max(.52, pair.payout + bump)) * 100) / 100;
}
var PAIRS = [
	{
		id: "usdclp",
		base: "USD",
		quote: "CLP",
		anchor: 867.39,
		digits: 4,
		payout: .68,
		vol: 45e-6
	},
	{
		id: "eurusd",
		base: "EUR",
		quote: "USD",
		anchor: 1.08642,
		digits: 5,
		payout: .82,
		vol: 9e-5
	},
	{
		id: "gbpjpy",
		base: "GBP",
		quote: "JPY",
		anchor: 188.426,
		digits: 3,
		payout: .76,
		vol: 11e-5
	},
	{
		id: "usdphp",
		base: "USD",
		quote: "PHP",
		anchor: 58.425,
		digits: 3,
		payout: .7,
		vol: 8e-5
	},
	{
		id: "xauusd",
		base: "XAU",
		quote: "USD",
		anchor: 2386.4,
		digits: 2,
		payout: .74,
		vol: 14e-5
	},
	{
		id: "btcusd",
		base: "BTC",
		quote: "USD",
		anchor: 97250,
		digits: 2,
		payout: .85,
		vol: 28e-5
	}
];
function pairById(id) {
	return PAIRS.find((pair) => pair.id === id) ?? PAIRS[0];
}
function pairLabel(pair) {
	return `${pair.base}/${pair.quote} OTC`;
}
function money(n) {
	return n.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});
}
function compactAmount(n) {
	return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
function formatDuration(sec) {
	const safe = Math.max(0, Math.floor(sec));
	const h = Math.floor(safe / 3600);
	const m = Math.floor(safe % 3600 / 60);
	const s = safe % 60;
	const p = (v) => String(v).padStart(2, "0");
	return `${p(h)}:${p(m)}:${p(s)}`;
}
function formatRemain(ms) {
	const total = Math.max(0, Math.ceil(ms / 1e3));
	const m = Math.floor(total / 60);
	const s = total % 60;
	return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function formatUtc8(ts) {
	if (!ts) return "--:--:--";
	const d = new Date(ts + 288e5);
	const p = (n) => String(n).padStart(2, "0");
	return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}
function formatPrice(n, digits) {
	if (!Number.isFinite(n)) return "—";
	return n.toFixed(digits);
}
function sma(values, period) {
	const out = [];
	let sum = 0;
	for (let i = 0; i < values.length; i++) {
		sum += values[i];
		if (i >= period) sum -= values[i - period];
		out.push(i >= period - 1 ? sum / period : null);
	}
	return out;
}
function rsi(values, period) {
	const out = new Array(values.length).fill(null);
	if (values.length <= period) return out;
	let gain = 0;
	let loss = 0;
	for (let i = 1; i <= period; i++) {
		const diff = values[i] - values[i - 1];
		if (diff >= 0) gain += diff;
		else loss -= diff;
	}
	let avgGain = gain / period;
	let avgLoss = loss / period;
	const at = (ag, al) => al === 0 ? 100 : 100 - 100 / (1 + ag / al);
	out[period] = at(avgGain, avgLoss);
	for (let i = period + 1; i < values.length; i++) {
		const diff = values[i] - values[i - 1];
		const g = diff > 0 ? diff : 0;
		const l = diff < 0 ? -diff : 0;
		avgGain = (avgGain * (period - 1) + g) / period;
		avgLoss = (avgLoss * (period - 1) + l) / period;
		out[i] = at(avgGain, avgLoss);
	}
	return out;
}
var EMPTY_MARKET = {
	ready: false,
	now: 0,
	prices: {},
	candles: {},
	sentiment: .5,
	remainMs: CANDLE_MS,
	prints: []
};
var snap = EMPTY_MARKET;
var listeners = /* @__PURE__ */ new Set();
var momenta = {};
var timer = null;
var runners = 0;
var sentiment = .5;
var printSeq = 1;
var resolver = null;
function onResolve(fn) {
	resolver = fn;
}
function emit(next) {
	snap = next;
	listeners.forEach((listener) => listener());
}
function getMarket() {
	return snap;
}
function subscribe(listener) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
function onMarket(listener) {
	return subscribe(listener);
}
function useMarket() {
	return (0, import_react.useSyncExternalStore)(subscribe, getMarket, () => EMPTY_MARKET);
}
function clamp(n, lo, hi) {
	return Math.max(lo, Math.min(hi, n));
}
function pushPrice(pair, price, momentum, drift) {
	const reversion = (pair.anchor - price) / pair.anchor * .01;
	const shock = (Math.random() - .5) * pair.vol * 2;
	const nextM = momentum * .7 + shock + reversion + drift;
	return {
		price: clamp(price * (1 + nextM), pair.anchor * .99, pair.anchor * 1.01),
		momentum: nextM
	};
}
function seedPair(pair, now) {
	const candles = [];
	let price = pair.anchor * .9975;
	let momentum = 0;
	const count = 96;
	const bucket = Math.floor(now / CANDLE_MS) * CANDLE_MS;
	for (let i = count; i >= 0; i--) {
		const phase = (count - i) / count;
		const drift = phase < .3 ? -pair.vol * .4 : phase < .68 ? pair.vol * .38 : (Math.random() - .5) * pair.vol * .15;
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
		candles.push({
			t: bucket - i * CANDLE_MS,
			o: open,
			h: high,
			l: low,
			c: price
		});
	}
	return {
		candles,
		price,
		momentum
	};
}
function bootTape() {
	const now = Date.now();
	const prices = {};
	const candles = {};
	for (const pair of PAIRS) {
		const seeded = seedPair(pair, now);
		prices[pair.id] = seeded.price;
		candles[pair.id] = seeded.candles;
		momenta[pair.id] = seeded.momentum;
	}
	sentiment = .48 + Math.random() * .08;
	emit({
		ready: true,
		now,
		prices,
		candles,
		sentiment,
		remainMs: CANDLE_MS - now % CANDLE_MS,
		prints: []
	});
}
function foldCandle(list, now, price) {
	const bucket = Math.floor(now / CANDLE_MS) * CANDLE_MS;
	const last = list[list.length - 1];
	if (!last || last.t !== bucket) return [...list, {
		t: bucket,
		o: price,
		h: price,
		l: price,
		c: price
	}].slice(-180);
	return [...list.slice(0, -1), {
		t: last.t,
		o: last.o,
		h: Math.max(last.h, price),
		l: Math.min(last.l, price),
		c: price
	}];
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
		prints.push({
			id: printSeq++,
			pairId: pair.id,
			price: next.price,
			up: next.price >= prev
		});
	}
	sentiment = clamp(sentiment + (Math.random() - .5) * .012, .34, .66);
	emit({
		ready: true,
		now,
		prices,
		candles,
		sentiment,
		remainMs: CANDLE_MS - now % CANDLE_MS,
		prints: prints.slice(-120)
	});
	resolver?.(now, prices);
}
function startMarket() {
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
var ALERT_DURATIONS = [
	3,
	5,
	10,
	15,
	30
];
function fromCloses(closes, source) {
	if (closes.length < 16) return null;
	const values = rsi(closes, 14);
	const reading = values[values.length - 1];
	const prevClose = closes[closes.length - 2];
	const lastClose = closes[closes.length - 1];
	if (reading == null || prevClose == null || lastClose == null) return null;
	const rsiBit = `${source}RSI 14 ${reading.toFixed(0)}`;
	if (reading <= 30 && lastClose > prevClose) return {
		side: "buy",
		reason: `Snap up · ${rsiBit}`
	};
	if (reading >= 70 && lastClose < prevClose) return {
		side: "sell",
		reason: `Snap down · ${rsiBit}`
	};
	return null;
}
function readSignal(snap, pairId) {
	if (!snap.ready) return null;
	return fromCloses(snap.candles[pairId]?.map((candle) => candle.c) ?? [], "");
}
function readTickSignal(prices) {
	return fromCloses(prices, "WebSocket · ");
}
var STREAMS = {
	eurusd: "eurusdt@trade",
	btcusd: "btcusdt@trade"
};
function hasLiveStream(pairId) {
	return pairId in STREAMS;
}
function startLiveAlerts(pairId, onPrice) {
	let socket = null;
	let current = "";
	let stopped = false;
	const open = (pair) => {
		const stream = STREAMS[pair];
		if (!stream || stopped) return;
		current = pair;
		socket = new WebSocket(`wss://stream.binance.com:9443/ws/${stream}`);
		socket.onmessage = (event) => {
			let price = NaN;
			try {
				const message = JSON.parse(String(event.data));
				price = Number(message.p);
			} catch {
				return;
			}
			if (Number.isFinite(price)) onPrice(pair, price);
		};
		socket.onclose = () => {
			if (!stopped && current === pair) window.setTimeout(() => open(pair), 2e3);
		};
	};
	const watch = window.setInterval(() => {
		const pair = pairId();
		if (pair === current) return;
		socket?.close();
		socket = null;
		current = "";
		open(pair);
	}, 1e3);
	open(pairId());
	return () => {
		stopped = true;
		window.clearInterval(watch);
		socket?.close();
	};
}
var POCKET_OPTION_URL = "https://pocketoption.com/en/login/";
var AMOUNTS = [
	1,
	5,
	10,
	25,
	50,
	100
];
var EXPIRIES = [
	3,
	5,
	10,
	15,
	30,
	60,
	120,
	300
];
var MAX_OPEN = 8;
var memory = {
	getItem: () => null,
	setItem: () => {},
	removeItem: () => {}
};
function trim(trades) {
	const open = trades.filter((trade) => !trade.result);
	const closed = trades.filter((trade) => trade.result).slice(0, 40);
	return [...open, ...closed];
}
function flashFor(trades, now) {
	if (trades.length === 0) return null;
	if (trades.length === 1) {
		const trade = trades[0];
		const pair = pairById(trade.pairId);
		const detail = trade.exit == null ? void 0 : `${formatPrice(trade.entry, pair.digits)} → ${formatPrice(trade.exit, pair.digits)}`;
		if (trade.result === "win") return {
			id: trade.id,
			tone: "win",
			text: `WIN +${(trade.profit ?? 0).toFixed(2)}`,
			detail
		};
		if (trade.result === "loss") return {
			id: trade.id,
			tone: "loss",
			text: `LOSS ${(trade.profit ?? 0).toFixed(2)}`,
			detail
		};
		return {
			id: trade.id,
			tone: "tie",
			text: "TIE · stake back",
			detail
		};
	}
	const net = trades.reduce((sum, trade) => sum + (trade.profit ?? 0), 0);
	return {
		id: `batch-${now}`,
		tone: net > 0 ? "win" : net < 0 ? "loss" : "tie",
		text: `${trades.length} closed ${net >= 0 ? "+" : ""}${net.toFixed(2)}`
	};
}
var useDesk = create()(persist((set, get) => ({
	pairId: "usdclp",
	balance: 250,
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
	alertDurations: [
		3,
		5,
		10
	],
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
		let balance = Number.isFinite(state.balance) ? state.balance : 250;
		let changed = false;
		const trades = state.trades.map((trade) => {
			if (trade.result || trade.expiresAt > now) return trade;
			changed = true;
			balance += trade.amount;
			return {
				...trade,
				result: "tie",
				exit: trade.entry,
				profit: 0
			};
		});
		const amount = Number.isFinite(state.amount) ? Math.min(500, Math.max(1, Math.round(state.amount))) : 1;
		const expirySec = EXPIRIES.includes(state.expirySec) ? state.expirySec : 15;
		const alertDurations = Array.isArray(state.alertDurations) ? state.alertDurations.filter((sec) => ALERT_DURATIONS.includes(sec)) : [
			3,
			5,
			10
		];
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
			booted: true
		});
		onResolve((ts, prices) => useDesk.getState().resolve(ts, prices));
	},
	setPair: (id) => set({
		pairId: pairById(id).id,
		sheet: null
	}),
	setAmount: (amount) => set({
		amount,
		sheet: null
	}),
	setExpiry: (sec) => set({
		expirySec: sec,
		sheet: null
	}),
	setPanel: (panel) => set({
		panel,
		sheet: null
	}),
	setSheet: (sheet) => set({ sheet }),
	toggle: (key) => set((state) => ({ [key]: !state[key] })),
	setChartMode: (mode) => set({ chartMode: mode }),
	setFrame: (frame) => set({ frame }),
	setAccountMode: (mode) => set({
		accountMode: mode,
		signal: null
	}),
	toggleAlertDuration: (sec) => set((state) => {
		return { alertDurations: state.alertDurations.includes(sec) ? state.alertDurations.filter((item) => item !== sec) : [...state.alertDurations, sec].sort((a, b) => a - b) };
	}),
	setNotify: (notify) => set({ notify }),
	setSignal: (signal) => set({ signal }),
	clearSignal: () => set({ signal: null }),
	clearFlash: () => set({ flash: null }),
	resetDemo: () => set({
		balance: 250,
		trades: [],
		amount: 1,
		expirySec: 15,
		pairId: "usdclp",
		sheet: null,
		flash: {
			id: `reset-${Date.now()}`,
			tone: "tie",
			text: "Demo reset · 250.00"
		}
	}),
	place: (side) => {
		const state = get();
		if (state.accountMode === "live") {
			const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 879px)").matches;
			set({ flash: {
				id: `live-${Date.now()}`,
				tone: "tie",
				text: "Opening your Pocket Option account",
				detail: mobile ? "On that page, tap the Start Aurea bookmark once" : "Use the Chrome extension on that tab"
			} });
			if (typeof window !== "undefined") window.open(mobile ? "https://m.pocketoption.com/" : POCKET_OPTION_URL, "_blank", "noopener,noreferrer");
			return;
		}
		const pair = pairById(state.pairId);
		const price = getMarket().prices[pair.id];
		const open = state.trades.filter((trade) => !trade.result).length;
		if (!price) {
			set({ flash: {
				id: `wait-${Date.now()}`,
				tone: "tie",
				text: "Tape still syncing"
			} });
			return;
		}
		if (state.amount > state.balance + 1e-9) {
			set({ flash: {
				id: `funds-${Date.now()}`,
				tone: "loss",
				text: "Not enough demo gold"
			} });
			return;
		}
		if (open >= MAX_OPEN) {
			set({ flash: {
				id: `cap-${Date.now()}`,
				tone: "tie",
				text: "8 floating trades max"
			} });
			return;
		}
		const now = Date.now();
		const trade = {
			id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
			pairId: pair.id,
			side,
			amount: state.amount,
			payout: payoutFor(pair, state.expirySec),
			entry: price,
			openedAt: now,
			expiresAt: now + state.expirySec * 1e3
		};
		set({
			balance: +(state.balance - state.amount).toFixed(2),
			trades: trim([trade, ...state.trades]),
			signal: null
		});
	},
	placeFor: (side, expirySec) => {
		set({
			expirySec,
			signal: null
		});
		get().place(side);
	},
	resolve: (now, prices) => {
		const state = get();
		if (!state.trades.some((trade) => !trade.result && trade.expiresAt <= now)) return;
		let balance = state.balance;
		const settled = [];
		set({
			trades: state.trades.map((trade) => {
				if (trade.result || trade.expiresAt > now) return trade;
				const exit = prices[trade.pairId] ?? trade.entry;
				let result = "tie";
				let profit = 0;
				if (exit === trade.entry) balance += trade.amount;
				else if (trade.side === "buy" ? exit > trade.entry : exit < trade.entry) {
					profit = +(trade.amount * trade.payout).toFixed(2);
					balance += trade.amount + profit;
					result = "win";
				} else {
					profit = -trade.amount;
					result = "loss";
				}
				const next = {
					...trade,
					exit,
					result,
					profit
				};
				settled.push(next);
				return next;
			}),
			balance: +balance.toFixed(2),
			flash: flashFor(settled, now)
		});
	}
}), {
	name: "aurea-desk",
	storage: createJSONStorage(() => typeof window === "undefined" ? memory : localStorage),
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
		rsiOn: state.rsiOn
	})
}));
function token(name, fallback) {
	if (typeof document === "undefined") return fallback;
	return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
function useCanvasPaint(draw) {
	const ref = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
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
function yScale(min, max, top, height) {
	const span = max - min || 1;
	return (value) => top + (max - value) / span * height;
}
function CandleChart({ pairId, digits, mode, showFast, showSlow, showRange, shift, onShift }) {
	const market = useMarket();
	const trades = useDesk((state) => state.trades);
	const frame = frameById(useDesk((state) => state.frame));
	const candles = aggregateCandles(market.candles[pairId] ?? [], frame.multiple);
	const expirySec = useDesk((state) => state.expirySec);
	const drag = (0, import_react.useRef)(null);
	const ref = useCanvasPaint((0, import_react.useCallback)((ctx, width, height) => {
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
		const sample = formatPrice(candles[candles.length - 1].c, digits);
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
		const timerScale = Math.max(.35, Math.min(1.35, Math.sqrt((expirySec || 5) / 30)));
		const guides = slice.length >= 20 && bandSd > 0 ? [
			{
				price: bandMid + 2 * bandSd * timerScale,
				label: "SELL",
				color: down
			},
			{
				price: bandMid,
				label: `WAIT ${expirySec}s`,
				color: gold
			},
			{
				price: bandMid - 2 * bandSd * timerScale,
				label: "BUY",
				color: up
			}
		] : [];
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
		const pad = (max - min) * .14 || view[view.length - 1].c * 4e-4;
		min -= pad;
		max += pad;
		const yOf = yScale(min, max, top, plotH);
		const slot = plotW / view.length;
		ctx.strokeStyle = grid;
		ctx.lineWidth = 1;
		ctx.font = `11px "IBM Plex Mono", ui-monospace, monospace`;
		ctx.fillStyle = muted;
		for (let i = 0; i < 4; i++) {
			const value = max - (max - min) * i / 3;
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
			ctx.globalAlpha = .7;
			for (const level of [sessionHi, sessionLo]) {
				const y = yOf(level);
				ctx.beginPath();
				ctx.moveTo(left, y);
				ctx.lineTo(left + plotW, y);
				ctx.stroke();
			}
			ctx.restore();
		}
		const trace = (series, color) => {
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
		} else view.forEach((candle, i) => {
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
			const bodyW = Math.max(3, slot * .62);
			ctx.fillRect(x - bodyW / 2, bodyTop, bodyW, bodyH);
		});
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
			ctx.fillText(guide.label, 14, y - 5);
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
			ctx.roundRect(12, y - 16, boxW, 16, 4);
			ctx.fill();
			ctx.fillStyle = trade.side === "buy" ? onBuy : onSell;
			ctx.fillText(label, 17, y - 4);
		});
		const last = view[view.length - 1];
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
	}, [
		candles,
		digits,
		expirySec,
		market.now,
		mode,
		pairId,
		shift,
		showFast,
		showRange,
		showSlow,
		trades
	]));
	const maxShift = Math.max(0, candles.length - 24);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "absolute inset-0",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
			ref,
			"aria-label": "Live candlestick chart",
			className: "h-full w-full touch-none",
			onPointerDown: (event) => {
				drag.current = {
					x: event.clientX,
					shift
				};
				event.currentTarget.setPointerCapture(event.pointerId);
			},
			onPointerMove: (event) => {
				if (!drag.current) return;
				const slots = Math.round(-(event.clientX - drag.current.x) / 12);
				onShift(Math.max(0, Math.min(maxShift, drag.current.shift + slots)));
			},
			onPointerUp: () => {
				drag.current = null;
			},
			onPointerCancel: () => {
				drag.current = null;
			}
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "pointer-events-none absolute top-2 right-36 left-3 truncate font-mono text-xs text-muted",
			children: market.ready ? `${formatUtc8(market.now)} UTC+8 · ${frame.label} ${formatRemain(frame.multiple * CANDLE_MS - market.now % (frame.multiple * CANDLE_MS))}` : "Syncing tape"
		})]
	});
}
function RsiChart({ pairId, period, shift }) {
	const market = useMarket();
	const frame = frameById(useDesk((state) => state.frame));
	const candles = aggregateCandles(market.candles[pairId] ?? [], frame.multiple);
	const ref = useCanvasPaint((0, import_react.useCallback)((ctx, width, height) => {
		const line = token("--color-ma-fast", "#c6e056");
		const slow = token("--color-ma-slow", "#f0a04b");
		const grid = token("--color-line", "#2a354c");
		const muted = token("--color-muted", "#8b97ad");
		if (candles.length < period + 2) return;
		const values = rsi(candles.map((candle) => candle.c), period);
		const count = Math.max(24, Math.min(56, Math.floor((width - 36) / 8)));
		const end = candles.length - shift;
		const start = Math.max(0, end - count);
		const left = 8;
		const right = 28;
		const top = 8;
		const plotH = Math.max(16, height - 16);
		const plotW = Math.max(20, width - left - right);
		const yOf = (value) => top + (100 - value) / 100 * plotH;
		ctx.font = `10px "IBM Plex Mono", ui-monospace, monospace`;
		for (const level of [
			30,
			50,
			70
		]) {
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
			const x = left + plotW * i / Math.max(1, visible - 1);
			const y = yOf(value);
			if (!drawing) {
				ctx.moveTo(x, y);
				drawing = true;
			} else ctx.lineTo(x, y);
		}
		ctx.stroke();
	}, [
		candles,
		period,
		shift
	]));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
		ref,
		"aria-label": `RSI ${period}`,
		className: "h-16 w-full"
	});
}
function floatingPnl(trade, price) {
	if (trade.result) return trade.profit ?? 0;
	if (price == null || price === trade.entry) return 0;
	return (trade.side === "buy" ? price > trade.entry : price < trade.entry) ? +(trade.amount * trade.payout).toFixed(2) : -trade.amount;
}
function latestRsi(candles, period) {
	if (candles.length < period + 2) return null;
	const values = rsi(candles.map((candle) => candle.c), period);
	for (let i = values.length - 1; i >= 0; i--) if (values[i] != null) return values[i];
	return null;
}
function GoldMark({ className }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: cn("grid place-items-center rounded-full bg-gold font-mono text-xs font-semibold text-on-gold", className),
		children: "G"
	});
}
function Mark({ base, quote }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: "relative inline-block h-6 w-9 shrink-0",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "absolute top-0 left-0 grid size-6 place-items-center rounded-full bg-gold font-mono text-xs font-semibold text-on-gold",
			children: base.slice(0, 1)
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "absolute top-0 left-3 grid size-6 place-items-center rounded-full bg-surface-2 font-mono text-xs text-ink ring-2 ring-surface",
			children: quote.slice(0, 1)
		})]
	});
}
function Terminal() {
	const boot = useDesk((state) => state.boot);
	const wide = useWide();
	const [pos, setPos] = (0, import_react.useState)({
		x: 0,
		y: 0
	});
	const [shift, setShift] = (0, import_react.useState)(0);
	const [legend, setLegend] = (0, import_react.useState)(true);
	const [rsiPeriod, setRsiPeriod] = (0, import_react.useState)(7);
	const pairId = useDesk((state) => state.pairId);
	const panel = useDesk((state) => state.panel);
	const sheet = useDesk((state) => state.sheet);
	const flash = useDesk((state) => state.flash);
	const chartMode = useDesk((state) => state.chartMode);
	const showFast = useDesk((state) => state.showFast);
	const showSlow = useDesk((state) => state.showSlow);
	const showRange = useDesk((state) => state.showRange);
	(0, import_react.useEffect)(() => {
		let stop = () => {};
		let alive = true;
		(async () => {
			await boot();
			if (!alive) return;
			stop = startMarket();
		})();
		return () => {
			alive = false;
			stop();
		};
	}, [boot]);
	(0, import_react.useEffect)(() => {
		setShift(0);
	}, [pairId]);
	(0, import_react.useEffect)(() => {
		if (!flash) return;
		const id = window.setTimeout(() => {
			if (useDesk.getState().flash?.id === flash.id) useDesk.getState().clearFlash();
		}, 2200);
		return () => window.clearTimeout(id);
	}, [flash]);
	(0, import_react.useEffect)(() => {
		const onKey = (event) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			const tag = event.target?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") return;
			if (event.key === "b" || event.key === "B") useDesk.getState().place("buy");
			if (event.key === "s" || event.key === "S") useDesk.getState().place("sell");
			if (event.key === "Escape") useDesk.getState().setSheet(null);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
	(0, import_react.useEffect)(() => {
		let last = 0;
		const prices = [];
		let livePair = "";
		const raise = (side, reason) => {
			const desk = useDesk.getState();
			if (!desk.alertsOn || desk.accountMode !== "demo" || desk.alertDurations.length === 0) return;
			if (desk.signal && Date.now() - desk.signal.at < 2e4) return;
			if (Date.now() - last < 15e3) return;
			last = Date.now();
			useDesk.getState().setSignal({
				id: `sig-${Date.now()}`,
				side,
				at: Date.now(),
				reason
			});
			if (desk.notify && typeof Notification !== "undefined" && Notification.permission === "granted") try {
				new Notification(`Aurea demo ${side.toUpperCase()}`, { body: `${reason}. Practice only, not a Pocket Option order.` });
			} catch {}
		};
		const stopMarket = onMarket(() => {
			const desk = useDesk.getState();
			if (hasLiveStream(desk.pairId)) return;
			const idea = readSignal(getMarket(), desk.pairId);
			if (idea) raise(idea.side, idea.reason);
		});
		const stopSocket = startLiveAlerts(() => useDesk.getState().pairId, (pairId, price) => {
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
		});
		return () => {
			stopMarket();
			stopSocket();
		};
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "vault relative min-h-dvh overflow-hidden text-ink",
		children: [wide && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wallpaper, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			className: cn("relative flex w-full flex-col overflow-hidden bg-bg", wide && "absolute top-1/2 left-1/2 border border-line shadow-2xl"),
			style: wide ? {
				width: "24rem",
				height: "min(860px, calc(100dvh - 32px))",
				borderRadius: "1.75rem",
				transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`
			} : { height: "100dvh" },
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Header, {
					wide,
					onGripDown: (event) => {
						if (!wide) return;
						if (event.target.closest("button")) return;
						event.currentTarget.setPointerCapture(event.pointerId);
						event.currentTarget.dataset.dragX = String(event.clientX);
						event.currentTarget.dataset.dragY = String(event.clientY);
						event.currentTarget.dataset.originX = String(pos.x);
						event.currentTarget.dataset.originY = String(pos.y);
					},
					onGripMove: (event) => {
						const node = event.currentTarget;
						if (node.dataset.dragX == null || node.dataset.originX == null || node.dataset.originY == null) return;
						const dx = event.clientX - Number(node.dataset.dragX);
						const dy = event.clientY - Number(node.dataset.dragY);
						const maxX = window.innerWidth / 2 - 48;
						const maxY = window.innerHeight / 2 - 48;
						setPos({
							x: Math.max(-maxX, Math.min(maxX, Number(node.dataset.originX) + dx)),
							y: Math.max(-maxY, Math.min(maxY, Number(node.dataset.originY) + dy))
						});
					},
					onGripUp: (event) => {
						delete event.currentTarget.dataset.dragX;
					}
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PairBar, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tape, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex min-h-0 flex-1 flex-col",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: cn("chart-well relative min-h-0", panel === "classic" ? "flex-1" : wide ? "h-52 shrink-0" : "h-44 shrink-0"),
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CandleChart, {
								pairId,
								digits: pairById(pairId).digits,
								mode: chartMode,
								showFast,
								showSlow,
								showRange,
								shift,
								onShift: setShift
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChartTools, {
								compact: !wide,
								legend,
								onToggleLegend: () => setLegend((value) => !value),
								onLive: () => setShift(0),
								shifted: shift > 0
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FrameSwitch, {}),
							flash && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlashBanner, {})
						]
					}), panel === "classic" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sentiment, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FloatingStrip, {}),
						wide && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ticket, {}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RsiBlock, {
							compact: !wide,
							period: rsiPeriod,
							shift,
							onCycle: () => setRsiPeriod((value) => value === 7 ? 14 : 7)
						})
					] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "min-h-0 flex-1 overflow-y-auto overscroll-contain",
						children: panel === "trades" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TradesPanel, {}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(InsightsPanel, { period: rsiPeriod })
					})]
				}),
				!wide && panel === "classic" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ticket, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MobileAlertDock, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Nav, { wide }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FloatAlert, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SignalPopup, {}),
				sheet && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sheets, {}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "sr-only",
					"aria-live": "polite",
					children: flash?.text ?? ""
				})
			]
		})]
	});
}
function useNarrow() {
	const [narrow, setNarrow] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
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
	const chips = (durations.length > 0 ? durations : [
		3,
		5,
		10
	]).slice(0, 4);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "border-t border-line bg-surface px-3 py-2",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mb-2 truncate text-xs text-muted",
				children: [signal ? `${signal.side === "buy" ? "BUY" : "SELL"} hint · ${signal.reason}` : "Alert", " · manual"]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mb-2 flex gap-1",
				children: chips.map((sec) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: cn("h-11 flex-1 rounded-lg font-mono text-xs", expirySec === sec ? "bg-gold text-on-gold" : "bg-bg text-muted"),
					onClick: () => useDesk.getState().setExpiry(sec),
					children: [sec, "s"]
				}, sec))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: cn("buy-btn h-12 rounded-xl text-base font-bold", signal?.side === "buy" && "ring-2 ring-gold"),
					"aria-label": "Alert buy",
					onClick: () => useDesk.getState().place("buy"),
					children: "BUY"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: cn("sell-btn h-12 rounded-xl text-base font-bold", signal?.side === "sell" && "ring-2 ring-gold"),
					"aria-label": "Alert sell",
					onClick: () => useDesk.getState().place("sell"),
					children: "SELL"
				})]
			})
		]
	});
}
function useWide() {
	const [wide, setWide] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pointer-events-none absolute inset-0",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute -bottom-24 -right-10 size-80 rounded-full bg-gold/15 blur-3xl" }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute top-1/4 -left-16 size-72 rounded-full bg-surface-2 blur-3xl" }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute inset-x-0 top-10 px-10",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs tracking-widest text-gold",
						children: "AUREA FLOAT"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "mt-2 max-w-xl text-4xl font-semibold text-ink",
						children: "Drag the desk. The tape keeps running."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 max-w-md text-sm text-muted",
						children: "Practice OTC calls and puts with demo gold. Nothing here is a real order."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-8 flex flex-wrap gap-x-8 gap-y-4",
						children: PAIRS.map((pair) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs text-muted",
							children: pairLabel(pair)
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "font-mono text-xl text-ink",
							children: formatPrice(market.prices[pair.id] ?? pair.anchor, pair.digits)
						})] }, pair.id))
					})
				]
			})
		]
	});
}
function Header({ wide, onGripDown, onGripMove, onGripUp }) {
	const balance = useDesk((state) => state.balance);
	const quiet = useDesk((state) => state.quiet);
	const accountMode = useDesk((state) => state.accountMode);
	const setSheet = useDesk((state) => state.setSheet);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
		className: cn("px-3 pb-2", wide ? "cursor-grab pt-3 touch-none" : "safe-top"),
		onPointerDown: onGripDown,
		onPointerMove: onGripMove,
		onPointerUp: onGripUp,
		onPointerCancel: onGripUp,
		children: [wide && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2 h-1 w-10 rounded-full bg-line" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "relative grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-ink",
					"aria-label": "Demo profile",
					onClick: () => setSheet("profile"),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserRound, { className: "size-5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute right-0 bottom-0 size-2.5 rounded-full bg-buy ring-2 ring-bg" })]
				}),
				wide && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-muted",
					"aria-pressed": quiet,
					"aria-label": quiet ? "Quiet tape on" : "Quiet tape off",
					onClick: () => useDesk.getState().toggle("quiet"),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Moon, { className: cn("size-5", quiet && "fill-gold text-gold") })
				}),
				wide && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "relative grid size-11 shrink-0 place-items-center rounded-2xl bg-surface-2 text-buy-2",
					"aria-label": "Open highest payout pair",
					onClick: () => {
						useDesk.getState().setPair("btcusd");
						useDesk.setState({ flash: {
							id: `promo-${Date.now()}`,
							tone: "win",
							text: "BTC/USD OTC pays 85%"
						} });
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Banknote, { className: "size-5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute -top-1 -right-1 rounded-md bg-buy px-1 py-0.5 font-mono text-xs font-semibold text-on-buy",
						children: "85%"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "gold-pill flex h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl px-3 text-left",
					onClick: () => setSheet("profile"),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1 text-xs text-muted",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "truncate",
								children: "Aurea Gold"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: accountMode === "live" ? "text-gold" : "text-buy-2",
								children: accountMode === "live" ? "Live" : "Demo"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "block font-mono text-base leading-tight text-ink",
							children: money(balance)
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "size-4 shrink-0 text-gold" })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "gold-btn grid size-12 shrink-0 place-items-center rounded-2xl",
					"aria-label": "Wallet",
					onClick: () => setSheet("profile"),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GoldMark, { className: "size-7" })
				})
			]
		})]
	});
}
function PairBar() {
	const pairId = useDesk((state) => state.pairId);
	const showRange = useDesk((state) => state.showRange);
	const open = useDesk((state) => state.trades.filter((trade) => !trade.result).length);
	const pair = pairById(pairId);
	const setSheet = useDesk((state) => state.setSheet);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex items-center gap-2 px-3 pb-2",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-3 text-left",
				onClick: () => setSheet("pairs"),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mark, {
						base: pair.base,
						quote: pair.quote
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "truncate text-sm font-semibold",
						children: pairLabel(pair)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "ml-auto size-4 shrink-0 text-muted" })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "grid size-11 place-items-center rounded-xl bg-surface text-muted",
				"aria-label": "Desk menu",
				onClick: () => setSheet("menu"),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ellipsis, { className: "size-5" })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "relative grid size-11 place-items-center rounded-xl bg-surface text-muted",
				"aria-pressed": showRange,
				"aria-label": showRange ? "Hide session range" : "Show session range",
				onClick: () => useDesk.getState().toggle("showRange"),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-5" }), open > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-buy px-1 font-mono text-xs text-on-buy",
					children: open
				})]
			})
		]
	});
}
function ChartTools({ compact, legend, onToggleLegend, onLive, shifted }) {
	const mode = useDesk((state) => state.chartMode);
	const showFast = useDesk((state) => state.showFast);
	const showSlow = useDesk((state) => state.showSlow);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "absolute top-12 left-2 z-10 flex flex-col gap-2",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 place-items-center rounded-xl border border-line bg-surface/90 text-gold",
					"aria-label": mode === "candle" ? "Switch to line" : "Switch to candles",
					onClick: () => useDesk.getState().setChartMode(mode === "candle" ? "line" : "candle"),
					children: mode === "candle" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChartCandlestick, { className: "size-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChartLine, { className: "size-5" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 place-items-center rounded-xl border border-line bg-surface/90 text-muted",
					"aria-label": legend ? "Hide averages" : "Show averages",
					onClick: onToggleLegend,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronLeft, { className: cn("size-5 transition-transform", !legend && "rotate-180") })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 place-items-center rounded-xl border border-line bg-surface/90 text-muted",
					"aria-label": "Jump to live candle",
					onClick: onLive,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowDownToLine, { className: "size-5" })
				})
			]
		}),
		legend && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: cn("absolute z-10 text-xs text-ink", compact ? "bottom-2 left-2 flex gap-2" : "top-12 left-16 space-y-1"),
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: cn("flex min-h-11 items-center gap-2", !showFast && "opacity-40"),
				onClick: () => useDesk.getState().toggle("showFast"),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-ma-fast",
					children: compact ? "MA 8" : "Moving average 8"
				})
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: cn("flex min-h-11 items-center gap-2", !showSlow && "opacity-40"),
				onClick: () => useDesk.getState().toggle("showSlow"),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-ma-slow",
					children: compact ? "MA 21" : "Moving average 21"
				})
			})]
		}),
		shifted && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-gold px-3 py-1 font-mono text-xs text-on-gold",
			onClick: onLive,
			children: "Back to live"
		})
	] });
}
function FrameSwitch() {
	const frame = useDesk((state) => state.frame);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "absolute top-2 right-2 z-10 flex gap-1",
		children: FRAMES.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			"aria-pressed": item.id === frame,
			className: cn("h-11 min-w-11 rounded-lg px-2 font-mono text-xs", item.id === frame ? "bg-gold text-on-gold" : "border border-line bg-surface/90 text-muted"),
			onClick: () => useDesk.getState().setFrame(item.id),
			children: item.label
		}, item.id))
	});
}
function Tape() {
	const pairId = useDesk((state) => state.pairId);
	const prints = useMarket().prints.filter((print) => print.pairId === pairId).slice(-7);
	const digits = pairById(pairId).digits;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mb-1 flex h-6 items-center gap-3 overflow-hidden px-3 font-mono text-xs",
		children: prints.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-muted",
			children: "Waiting for prints"
		}) : prints.map((print) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: print.up ? "text-buy-2" : "text-sell",
			children: formatPrice(print.price, digits)
		}, print.id))
	});
}
function SignalPopup() {
	const signal = useDesk((state) => state.signal);
	const alertsOn = useDesk((state) => state.alertsOn);
	const [closedId, setClosedId] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		if (!signal || !alertsOn) return;
		const timer = window.setTimeout(() => setClosedId(signal.id), 12e3);
		return () => window.clearTimeout(timer);
	}, [signal, alertsOn]);
	if (!alertsOn || !signal || closedId === signal.id) return null;
	const buy = signal.side === "buy";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "absolute inset-0 z-30 flex items-center justify-center bg-black/55",
		onClick: () => setClosedId(signal.id),
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: cn("w-[min(20rem,calc(100%-2rem))] rounded-3xl border-2 bg-surface px-5 py-6 text-center shadow-2xl", buy ? "border-buy" : "border-sell"),
			role: "alertdialog",
			"aria-label": buy ? "BUY" : "SELL",
			onClick: (event) => event.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: cn("text-5xl font-black tracking-wide", buy ? "text-buy-2" : "text-sell"),
					children: buy ? "BUY" : "SELL"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-2 text-sm text-muted",
					children: [signal.reason, ". Not a click. You still press the button."]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mt-4 h-10 w-full rounded-xl bg-surface-2 text-sm font-bold",
					onClick: () => setClosedId(signal.id),
					children: "Close"
				})
			]
		})
	});
}
function FlashBanner() {
	const flash = useDesk((state) => state.flash);
	if (!flash) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: cn("flash-in pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2 px-4 py-2 text-center font-mono text-sm", flash.detail ? "min-w-40 rounded-2xl" : "rounded-full", flash.tone === "win" && "bg-buy text-on-buy", flash.tone === "loss" && "bg-sell text-on-sell", flash.tone === "tie" && "bg-surface-2 text-ink"),
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: flash.text }), flash.detail && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-0.5 text-xs opacity-90",
			children: flash.detail
		})]
	});
}
function FloatAlert() {
	const signal = useDesk((state) => state.signal);
	const alertsOn = useDesk((state) => state.alertsOn);
	const durations = useDesk((state) => state.alertDurations);
	const expirySec = useDesk((state) => state.expirySec);
	const narrow = useNarrow();
	const [open, setOpen] = (0, import_react.useState)(true);
	const [spot, setSpot] = (0, import_react.useState)({
		x: 16,
		y: 112
	});
	const pipRef = (0, import_react.useRef)(null);
	const drag = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (signal) setOpen(true);
	}, [signal]);
	(0, import_react.useEffect)(() => {
		const pip = pipRef.current;
		if (!pip || pip.closed) return;
		paintAlertWindow(pip);
	}, [
		signal,
		durations,
		alertsOn
	]);
	if (narrow || !alertsOn) return null;
	const chips = durations.length > 0 ? durations : [5];
	const hot = signal != null;
	const onGripDown = (event) => {
		if (event.target.closest("[data-nodrag]")) return;
		const shell = event.currentTarget.parentElement;
		const bounds = shell?.parentElement?.getBoundingClientRect();
		if (!shell || !bounds) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		drag.current = {
			x: event.clientX - spot.x,
			y: event.clientY - spot.y,
			moved: false
		};
		shell.dataset.w = String(shell.offsetWidth);
		shell.dataset.h = String(shell.offsetHeight);
		shell.dataset.bw = String(bounds.width);
		shell.dataset.bh = String(bounds.height);
	};
	const onGripMove = (event) => {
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
			y: Math.max(8, Math.min(maxY, event.clientY - current.y))
		});
	};
	const onGripUp = () => {
		if (drag.current && !drag.current.moved) setOpen((value) => !value);
		drag.current = null;
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: cn("absolute z-20 rounded-2xl shadow-2xl", hot ? signal.side === "buy" ? "bg-buy text-on-buy" : "bg-sell text-on-sell" : "border border-line bg-surface text-ink", open ? "w-56" : "w-auto"),
		style: {
			left: spot.x,
			top: spot.y
		},
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex cursor-grab touch-none items-center gap-2 px-3 py-2",
			onPointerDown: onGripDown,
			onPointerMove: onGripMove,
			onPointerUp: onGripUp,
			onPointerCancel: onGripUp,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "min-w-0 flex-1 truncate text-sm font-bold",
				children: signal ? `${signal.side === "buy" ? "BUY" : "SELL"} alert` : "Alert"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				"data-nodrag": true,
				className: "text-xs underline",
				onClick: () => void popAlert(pipRef),
				children: "Top"
			})]
		}), open && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "px-3 pb-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-xs opacity-90",
					children: [signal ? `${signal.reason}. ` : "Watching. ", "Ikaw ang pipindot."]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-2 flex gap-1",
					children: chips.map((sec) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						"data-nodrag": true,
						className: cn("h-11 flex-1 rounded-lg font-mono text-xs", expirySec === sec ? "bg-gold text-on-gold" : "bg-bg/25"),
						onClick: () => useDesk.getState().setExpiry(sec),
						children: [sec, "s"]
					}, sec))
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-2 grid grid-cols-2 gap-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						"data-nodrag": true,
						className: cn("buy-btn h-10 rounded-lg text-sm font-bold", signal?.side === "buy" && "ring-2 ring-gold"),
						onClick: () => useDesk.getState().place("buy"),
						children: "BUY"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						"data-nodrag": true,
						className: cn("sell-btn h-10 rounded-lg text-sm font-bold", signal?.side === "sell" && "ring-2 ring-gold"),
						onClick: () => useDesk.getState().place("sell"),
						children: "SELL"
					})]
				}),
				signal && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					"data-nodrag": true,
					className: "mt-2 text-xs underline",
					onClick: () => useDesk.getState().clearSignal(),
					children: "Dismiss"
				})
			]
		})]
	});
}
function popAlert(pipRef) {
	const host = window;
	if (!host.documentPictureInPicture) {
		useDesk.setState({ flash: {
			id: `pip-${Date.now()}`,
			tone: "tie",
			text: "On-top float needs desktop Chrome",
			detail: "On a phone, use split screen. It cannot cover Pocket Option."
		} });
		return;
	}
	host.documentPictureInPicture.requestWindow({
		width: 300,
		height: 188
	}).then((pip) => {
		pipRef.current = pip;
		paintAlertWindow(pip);
		pip.addEventListener("pagehide", () => {
			pipRef.current = null;
		});
	});
}
function paintAlertWindow(pip) {
	const doc = pip.document;
	const desk = useDesk.getState();
	const read = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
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
	doc.querySelectorAll("[data-place]").forEach((button) => {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mx-3 mb-2 flex h-6 overflow-hidden rounded-full",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative bg-buy",
				style: { width: `${buyers}%` },
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "absolute top-1/2 left-2 -translate-y-1/2 font-mono text-xs text-on-buy",
					children: [buyers, "%"]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "w-0.5 bg-bg" }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative flex-1 bg-sell",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "absolute top-1/2 right-2 -translate-y-1/2 font-mono text-xs text-on-sell",
					children: [sellers, "%"]
				})
			})
		]
	});
}
function FloatingStrip() {
	const market = useMarket();
	const trades = useDesk((state) => state.trades);
	const quiet = useDesk((state) => state.quiet);
	const open = trades.filter((trade) => !trade.result);
	if (open.length === 0 || quiet) return null;
	const net = open.reduce((sum, trade) => sum + floatingPnl(trade, market.prices[trade.pairId]), 0);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		className: "mx-3 mb-2 flex h-9 items-center justify-between rounded-xl bg-surface-2 px-3 text-xs",
		onClick: () => useDesk.getState().setPanel("trades"),
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "text-muted",
			children: [open.length, " floating"]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: cn("font-mono", net >= 0 ? "text-buy-2" : "text-sell"),
			children: [net >= 0 ? "+" : "", net.toFixed(2)]
		})]
	});
}
function Ticket() {
	const pairId = useDesk((state) => state.pairId);
	const amount = useDesk((state) => state.amount);
	const expirySec = useDesk((state) => state.expirySec);
	const balance = useDesk((state) => state.balance);
	const accountMode = useDesk((state) => state.accountMode);
	const market = useMarket();
	const payout = payoutFor(pairById(pairId), expirySec);
	const broke = amount > balance;
	const live = accountMode === "live";
	const pct = `${Math.round(payout * 100)}%`;
	const place = (side) => useDesk.getState().place(side);
	const nudge = (dir) => {
		const cap = Math.max(1, Math.min(500, Math.floor(balance)));
		useDesk.setState({ amount: Math.min(cap, Math.max(1, amount + dir)) });
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mx-3 mb-2 rounded-2xl border border-line bg-surface p-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mb-2 flex gap-1",
				children: [
					3,
					5,
					10
				].map((sec) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: cn("h-11 flex-1 rounded-lg font-mono text-sm", expirySec === sec ? "bg-gold text-on-gold" : "bg-bg text-muted"),
					onClick: () => useDesk.getState().setExpiry(sec),
					children: [sec, "s"]
				}, sec))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mb-1 block text-xs text-muted",
					children: "Time"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "flex h-12 w-full items-center justify-between rounded-xl border border-line bg-bg px-3 font-mono text-base",
					onClick: () => useDesk.getState().setSheet("time"),
					children: [formatDuration(expirySec), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "size-4 text-muted" })]
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mb-1 block text-xs text-muted",
					children: "Amount"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex h-12 items-center rounded-xl border border-line bg-bg",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid h-12 w-12 place-items-center text-muted",
							"aria-label": "Decrease amount",
							onClick: () => nudge(-1),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minus, { className: "size-4" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-12 min-w-0 flex-1 font-mono text-base",
							onClick: () => useDesk.getState().setSheet("amount"),
							children: compactAmount(amount)
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid h-12 w-12 place-items-center text-muted",
							"aria-label": "Increase amount",
							onClick: () => nudge(1),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "size-4" })
						})
					]
				})] })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-2 grid grid-cols-2 gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "buy-btn flex h-16 flex-col items-center justify-center rounded-xl",
					disabled: broke || !market.ready,
					onClick: () => place("buy"),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-base font-bold tracking-wide",
						children: "BUY"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-mono text-sm",
						children: pct
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: "sell-btn flex h-16 flex-col items-center justify-center rounded-xl",
					disabled: broke || !market.ready,
					onClick: () => place("sell"),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-base font-bold tracking-wide",
						children: "SELL"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-mono text-sm",
						children: pct
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: cn("mt-2 text-center font-mono text-xs", broke && !live ? "text-sell" : "text-muted"),
				children: live ? "Live opens Pocket Option. Walang order na ipinapadala dito." : broke ? "Not enough demo gold" : `Win pays +${money(amount * payout)}`
			})
		]
	});
}
function RsiBlock({ compact, period, shift, onCycle }) {
	const pairId = useDesk((state) => state.pairId);
	const market = useMarket();
	const frame = frameById(useDesk((state) => state.frame));
	const value = latestRsi(aggregateCandles(market.candles[pairId] ?? [], frame.multiple), period);
	if (!useDesk((state) => state.rsiOn)) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "border-t border-line px-3 py-1",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2 text-xs",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 place-items-center text-muted",
					"aria-label": "Hide RSI",
					onClick: () => useDesk.getState().toggle("rsiOn"),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "size-5" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "font-medium",
					children: ["RSI ", period]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 place-items-center",
					"aria-label": "Cycle RSI period",
					onClick: onCycle,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, { className: "size-4 text-muted" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "ml-auto font-mono text-ma-fast",
					children: value == null ? "—" : value.toFixed(1)
				})
			]
		}), !compact && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RsiChart, {
			pairId,
			period,
			shift
		})]
	});
}
function Nav({ wide }) {
	const panel = useDesk((state) => state.panel);
	const open = useDesk((state) => state.trades.filter((trade) => !trade.result).length);
	const setPanel = useDesk((state) => state.setPanel);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
		className: cn("mt-auto grid grid-cols-3 border-t border-line px-2 pt-1", wide ? "pb-3" : "safe-bottom"),
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavButton, {
				active: panel === "trades",
				label: "Trades",
				badge: open,
				onClick: () => setPanel("trades"),
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChartCandlestick, { className: "size-5" })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(NavButton, {
				active: panel === "insights",
				label: "Insights",
				onClick: () => setPanel("insights"),
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "size-5" })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "flex items-center justify-center py-1",
				onClick: () => setPanel("classic"),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: cn("flex items-center gap-1 rounded-2xl px-2 py-2 text-xs whitespace-nowrap", panel === "classic" ? "mode-pill bg-surface text-ink" : "text-muted"),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChartLine, { className: "size-4" }), wide ? "Classic mode" : "Classic"]
				})
			})
		]
	});
}
function NavButton({ active, label, onClick, icon, badge }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		className: cn("relative flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs", active ? "text-gold" : "text-muted"),
		onClick,
		children: [
			icon,
			label,
			!!badge && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "absolute top-1 right-6 grid min-w-4 place-items-center rounded-full bg-buy px-1 font-mono text-xs text-on-buy",
				children: badge
			})
		]
	});
}
function TradesPanel() {
	const market = useMarket();
	const trades = useDesk((state) => state.trades);
	const open = trades.filter((trade) => !trade.result);
	const closed = trades.filter((trade) => trade.result);
	const net = open.reduce((sum, trade) => sum + floatingPnl(trade, market.prices[trade.pairId]), 0);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4 px-3 py-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-end justify-between",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-base font-semibold",
					children: "Floating"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-muted",
					children: "Open calls and puts. They close on their own."
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: cn("font-mono text-sm", net >= 0 ? "text-buy-2" : "text-sell"),
					children: [net >= 0 ? "+" : "", net.toFixed(2)]
				})]
			}),
			open.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "rounded-2xl border border-dashed border-line px-3 py-6 text-center text-sm text-muted",
				children: "Wala pang floating trade. BUY kung tataas, SELL kung bababa."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "space-y-2",
				children: open.map((trade) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TradeRow, {
					trade,
					now: market.now,
					price: market.prices[trade.pairId]
				}, trade.id))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "text-base font-semibold",
				children: "Settled"
			}),
			closed.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm text-muted",
				children: "Closed trades land here."
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "space-y-2",
				children: closed.map((trade) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TradeRow, {
					trade,
					now: market.now,
					price: market.prices[trade.pairId]
				}, trade.id))
			})
		]
	});
}
function TradeRow({ trade, now, price }) {
	const pair = pairById(trade.pairId);
	const pnl = floatingPnl(trade, price);
	const live = trade.result ? trade.exit : price;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
		className: "flex items-center gap-3 rounded-2xl bg-surface px-3 py-2",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: cn("grid h-10 w-14 shrink-0 place-items-center rounded-xl font-mono text-xs font-semibold", trade.side === "buy" ? "bg-buy text-on-buy" : "bg-sell text-on-sell"),
				children: trade.side === "buy" ? "BUY" : "SELL"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "min-w-0 flex-1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "block truncate text-sm",
					children: pairLabel(pair)
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "font-mono text-xs text-muted",
					children: [formatPrice(trade.entry, pair.digits), live != null ? ` → ${formatPrice(live, pair.digits)}` : ""]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "text-right",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: cn("block font-mono text-sm", pnl > 0 ? "text-buy-2" : pnl < 0 ? "text-sell" : "text-muted"),
					children: [pnl > 0 ? "+" : "", pnl.toFixed(2)]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "font-mono text-xs text-muted",
					children: trade.result ? trade.result.toUpperCase() : formatRemain(trade.expiresAt - (now || Date.now()))
				})]
			})
		]
	});
}
function InsightsPanel({ period }) {
	const market = useMarket();
	const trades = useDesk((state) => state.trades);
	const pair = pairById(useDesk((state) => state.pairId));
	const candles = aggregateCandles(market.candles[pair.id] ?? [], frameById(useDesk((state) => state.frame)).multiple);
	const payout = payoutFor(pair, useDesk((state) => state.expirySec));
	const closed = trades.filter((trade) => trade.result && trade.result !== "tie");
	const wins = closed.filter((trade) => trade.result === "win").length;
	const rate = closed.length ? Math.round(wins / closed.length * 100) : 0;
	const net = trades.reduce((sum, trade) => sum + (trade.result ? trade.profit ?? 0 : 0), 0);
	const openNet = trades.filter((trade) => !trade.result).reduce((sum, trade) => sum + floatingPnl(trade, market.prices[trade.pairId]), 0);
	const reading = latestRsi(candles, period);
	const mood = reading == null ? "Waiting" : reading > 70 ? "Stretched up" : reading < 30 ? "Stretched down" : "Mid range";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-3 px-3 py-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-gold/40 bg-surface px-3 py-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm font-semibold text-gold",
					children: "Demo only"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-1 text-sm text-muted",
					children: "Practice lang ito. Demo gold — hindi totoong pera, walang deposit, walang payout sa labas ng desk."
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-3 gap-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Hit rate",
						value: closed.length ? `${rate}%` : "—"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Net",
						value: `${net >= 0 ? "+" : ""}${net.toFixed(2)}`
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
						label: "Floating",
						value: `${openNet >= 0 ? "+" : ""}${openNet.toFixed(2)}`
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-surface px-3 py-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-xs text-muted",
						children: [
							pairLabel(pair),
							" · ",
							formatUtc8(market.now),
							" UTC+8"
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 font-mono text-2xl",
						children: formatPrice(market.prices[pair.id] ?? pair.anchor, pair.digits)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1 text-sm text-muted",
						children: [
							"RSI ",
							period,
							" is ",
							reading == null ? "warming up" : reading.toFixed(1),
							" — ",
							mood,
							". Demo payout",
							" ",
							Math.round(payout * 100),
							"%."
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-2",
				children: PAIRS.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					className: cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left", item.id === pair.id ? "bg-surface-2" : "bg-surface"),
					onClick: () => useDesk.getState().setPair(item.id),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mark, {
							base: item.base,
							quote: item.quote
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "min-w-0 flex-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "block text-sm",
								children: pairLabel(item)
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-mono text-xs text-muted",
								children: formatPrice(market.prices[item.id] ?? item.anchor, item.digits)
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "font-mono text-sm text-gold",
							children: [Math.round(item.payout * 100), "%"]
						})
					]
				}, item.id))
			})
		]
	});
}
function Stat({ label, value }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-2xl bg-surface px-2 py-2 text-center",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "text-xs text-muted",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "font-mono text-sm text-ink",
			children: value
		})]
	});
}
function Sheets() {
	const sheet = useDesk((state) => state.sheet);
	const close = () => useDesk.getState().setSheet(null);
	if (!sheet) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "absolute inset-0 z-30 flex flex-col justify-end bg-bg/70",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "absolute inset-0",
			"aria-label": "Close",
			onClick: close
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "sheet-panel sheet-in relative z-10 overflow-y-auto rounded-t-3xl border border-line bg-surface px-4 pt-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-3 h-1 w-10 rounded-full bg-line" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-base font-semibold",
						children: sheetTitle(sheet)
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "grid size-12 place-items-center rounded-full bg-surface-2 text-muted",
						"aria-label": "Close sheet",
						onClick: close,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
					})]
				}),
				sheet === "pairs" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PairSheet, {}),
				sheet === "time" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TimeSheet, {}),
				sheet === "amount" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AmountSheet, {}),
				sheet === "profile" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProfileSheet, {}),
				sheet === "menu" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuSheet, {})
			]
		})]
	});
}
function sheetTitle(sheet) {
	if (sheet === "pairs") return "Pairs";
	if (sheet === "time") return "Expiry";
	if (sheet === "amount") return "Amount";
	if (sheet === "profile") return "Demo wallet";
	return "Desk";
}
function PairSheet() {
	const market = useMarket();
	const pairId = useDesk((state) => state.pairId);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "space-y-2",
		children: PAIRS.map((pair) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			className: cn("flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left", pair.id === pairId ? "bg-bg ring-1 ring-gold" : "bg-bg"),
			onClick: () => useDesk.getState().setPair(pair.id),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mark, {
					base: pair.base,
					quote: pair.quote
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "min-w-0 flex-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "block text-sm font-medium",
						children: pairLabel(pair)
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "font-mono text-xs text-muted",
						children: [Math.round(pair.payout * 100), "% payout"]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "font-mono text-sm",
					children: formatPrice(market.prices[pair.id] ?? pair.anchor, pair.digits)
				})
			]
		}, pair.id))
	});
}
function TimeSheet() {
	const expirySec = useDesk((state) => state.expirySec);
	const pair = pairById(useDesk((state) => state.pairId));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "grid grid-cols-2 gap-2",
		children: [EXPIRIES.map((sec) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			className: cn("flex h-14 flex-col items-center justify-center rounded-2xl font-mono", sec === expirySec ? "bg-gold text-on-gold" : "bg-bg text-ink"),
			onClick: () => useDesk.getState().setExpiry(sec),
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-base",
				children: formatDuration(sec)
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "text-xs opacity-80",
				children: [Math.round(payoutFor(pair, sec) * 100), "%"]
			})]
		}, sec)), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "col-span-2 pt-2 text-center text-xs text-muted",
			children: "Mas mahaba ang expiry, mas mataas ang demo payout. Kusang nagsasara ang trade."
		})]
	});
}
function AmountSheet() {
	const amount = useDesk((state) => state.amount);
	const balance = useDesk((state) => state.balance);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "grid grid-cols-3 gap-2",
		children: AMOUNTS.map((value) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			disabled: value > balance,
			className: cn("flex h-14 flex-col items-center justify-center rounded-2xl font-mono", value === amount ? "bg-gold text-on-gold" : "bg-bg text-ink"),
			onClick: () => useDesk.getState().setAmount(value),
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-base",
				children: value
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-xs opacity-70",
				children: "gold"
			})]
		}, value))
	});
}
function ProfileSheet() {
	const balance = useDesk((state) => state.balance);
	const trades = useDesk((state) => state.trades);
	const wins = trades.filter((trade) => trade.result === "win").length;
	const losses = trades.filter((trade) => trade.result === "loss").length;
	const net = trades.reduce((sum, trade) => sum + (trade.result ? trade.profit ?? 0 : 0), 0);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-bg px-3 py-4 text-center",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-muted",
						children: "Aurea Gold · Demo"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 font-mono text-3xl",
						children: money(balance)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1 text-xs text-muted",
						children: [
							wins,
							"W · ",
							losses,
							"L · net ",
							net >= 0 ? "+" : "",
							net.toFixed(2)
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 text-sm",
				onClick: () => useDesk.getState().resetDemo(),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "size-4" }),
					"Reset demo to ",
					money(250)
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-center text-xs text-muted",
				children: "Practice lang. Hindi ito broker, wallet, o totoong gold. Bagsak o panalo, demo numbers lang."
			})
		]
	});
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
	const [installReady, setInstallReady] = (0, import_react.useState)(false);
	const promptRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const onPrompt = (event) => {
			event.preventDefault();
			promptRef.current = event;
			setInstallReady(true);
		};
		window.addEventListener("beforeinstallprompt", onPrompt);
		return () => window.removeEventListener("beforeinstallprompt", onPrompt);
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: cn("h-12 rounded-2xl text-sm font-semibold", accountMode === "demo" ? "bg-gold text-on-gold" : "bg-bg text-muted"),
					onClick: () => useDesk.getState().setAccountMode("demo"),
					children: "Demo"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: cn("h-12 rounded-2xl text-sm font-semibold", accountMode === "live" ? "bg-gold text-on-gold" : "bg-bg text-muted"),
					onClick: () => useDesk.getState().setAccountMode("live"),
					children: "Live"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-xs text-muted",
				children: [
					"Demo gold stays in Aurea. Live does not log in to Pocket Option and does not send orders —",
					" ",
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
						className: "text-gold underline",
						href: POCKET_OPTION_URL,
						target: "_blank",
						rel: "noreferrer",
						children: "open their site"
					}),
					"."
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-bg px-3 py-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-sm",
							children: alertsOn ? "Alerts on" : "Alerts off"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: cn("h-11 rounded-lg px-3 text-xs", alertsOn ? "bg-gold text-on-gold" : "bg-surface-2 text-muted"),
							onClick: () => useDesk.getState().toggle("alertsOn"),
							children: alertsOn ? "On" : "Off"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 text-xs text-muted",
						children: "The alert floats on this desk. Drag it. Top pops it above other windows in desktop Chrome. It cannot cover Pocket Option."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-2 flex flex-wrap gap-1",
						children: ALERT_DURATIONS.map((sec) => {
							const on = alertDurations.includes(sec);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								"aria-pressed": on,
								className: cn("h-11 rounded-lg px-3 font-mono text-xs", on ? "bg-gold text-on-gold" : "bg-surface-2 text-muted"),
								onClick: () => useDesk.getState().toggleAlertDuration(sec),
								children: [sec, "s"]
							}, sec);
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mt-2 text-xs text-gold underline",
						onClick: () => {
							if (typeof Notification === "undefined") {
								useDesk.setState({ flash: {
									id: `note-${Date.now()}`,
									tone: "tie",
									text: "No notification support here"
								} });
								return;
							}
							Notification.requestPermission().then((permission) => {
								useDesk.getState().setNotify(permission === "granted");
							});
						},
						children: notify ? "Phone alerts on" : "Allow phone alerts"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-bg px-3 py-3 text-sm",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-medium",
						children: "Phone and Chrome"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 text-xs text-muted",
						children: "Phone: add Aurea to the home screen. Chrome: download the extension, then Load unpacked."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-2 flex gap-2",
						children: [installReady ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-10 flex-1 rounded-xl bg-gold text-xs font-semibold text-on-gold",
							onClick: () => {
								promptRef.current?.prompt();
								setInstallReady(false);
							},
							children: "Install app"
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							className: "grid h-10 flex-1 place-items-center rounded-xl bg-surface-2 text-xs",
							href: "/?install=1",
							children: "Phone install"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							className: "grid h-10 flex-1 place-items-center rounded-xl bg-gold text-xs font-semibold text-on-gold",
							href: "/pocket.html",
							children: "Pocket on phone"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mt-2 text-xs text-gold underline",
						onClick: () => {
							const link = window.location.href.split("#")[0];
							navigator.clipboard?.writeText(link);
							useDesk.setState({ flash: {
								id: `link-${Date.now()}`,
								tone: "tie",
								text: "Aurea link copied"
							} });
						},
						children: "Copy Aurea link for the extension"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 text-xs text-muted",
						children: "Desktop Chrome: reload the extension (1.3.0). Auto stays off until you turn it on. On a live Pocket Option account, these clicks are real orders, and this check does not show that the signal is accurate there."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
						className: "mt-2 inline-block text-xs text-gold underline",
						href: "/aurea-extension.zip",
						download: true,
						children: "Chrome zip"
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuRow, {
				label: mode === "candle" ? "Candles" : "Line",
				hint: "Chart style",
				onClick: () => useDesk.getState().setChartMode(mode === "candle" ? "line" : "candle")
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuRow, {
				label: quiet ? "Quiet on" : "Quiet off",
				hint: "Hides the floating strip",
				onClick: () => useDesk.getState().toggle("quiet")
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuRow, {
				label: rsiOn ? "RSI on" : "RSI off",
				hint: "Oscillator under the ticket",
				onClick: () => useDesk.getState().toggle("rsiOn")
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuRow, {
				label: showRange ? "Range on" : "Range off",
				hint: "Session high and low",
				onClick: () => useDesk.getState().toggle("showRange")
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "px-1 text-xs text-muted",
				children: "Keys: B buy, S sell. On a wide screen, drag the top of the desk."
			})
		]
	});
}
function MenuRow({ label, hint, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		className: "flex w-full items-center justify-between rounded-2xl bg-bg px-3 py-3 text-left",
		onClick,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "block text-sm",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-xs text-muted",
			children: hint
		})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "size-4 -rotate-90 text-muted" })]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, {});
}
export { Home as component };
