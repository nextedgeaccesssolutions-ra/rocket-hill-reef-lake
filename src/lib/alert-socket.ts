const STREAMS: Record<string, string> = {
  eurusd: "eurusdt@trade",
  btcusd: "btcusdt@trade",
};

export function hasLiveStream(pairId: string) {
  return pairId in STREAMS;
}

export function startLiveAlerts(pairId: () => string, onPrice: (pairId: string, price: number) => void) {
  let socket: WebSocket | null = null;
  let current = "";
  let stopped = false;

  const open = (pair: string) => {
    const stream = STREAMS[pair];
    if (!stream || stopped) return;
    current = pair;
    socket = new WebSocket(`wss://stream.binance.com:9443/ws/${stream}`);
    socket.onmessage = (event) => {
      let price = Number.NaN;
      try {
        const message = JSON.parse(String(event.data)) as { p?: string };
        price = Number(message.p);
      } catch {
        return;
      }
      if (Number.isFinite(price)) onPrice(pair, price);
    };
    socket.onclose = () => {
      if (!stopped && current === pair) window.setTimeout(() => open(pair), 2000);
    };
  };

  const watch = window.setInterval(() => {
    const pair = pairId();
    if (pair === current) return;
    socket?.close();
    socket = null;
    current = "";
    open(pair);
  }, 1000);

  open(pairId());
  return () => {
    stopped = true;
    window.clearInterval(watch);
    socket?.close();
  };
}
