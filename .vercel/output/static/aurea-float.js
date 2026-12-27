(() => {
  if (window.__aureaFloat) return;
  window.__aureaFloat = true;

  const PRICE = /^\d{1,6}\.\d{2,6}$/;
  const host = document.createElement("div");
  host.id = "aurea-float-host";
  host.style.cssText = "all:initial;position:fixed;z-index:2147483646;top:0;left:0;";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    .card { position: fixed; top: 72px; right: 12px; width: 196px; border-radius: 16px;
      background: #141c2b; color: #e8edf7; font: 13px/1.35 system-ui, sans-serif;
      box-shadow: 0 12px 40px rgba(0,0,0,.45); border: 1px solid #2a354c; user-select: none; }
    .head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; cursor: grab; touch-action: none; }
    .name { font-weight: 700; font-size: 13px; }
    .tag { margin-left: auto; font-size: 11px; color: #e6b34d; }
    .body { padding: 0 10px 10px; }
    .side { font-weight: 800; font-size: 15px; }
    .buy { color: #3dce7a; }
    .sell { color: #ff7a59; }
    .wait { color: #8b97ad; }
    .meta { margin-top: 2px; color: #8b97ad; font-size: 11px; }
    .note { margin-top: 6px; color: #8b97ad; font-size: 11px; }
    .auto { width: 100%; height: 32px; margin-top: 8px; border: 0; border-radius: 10px; background: #243044; color: #e8edf7; font-weight: 700; cursor: pointer; }
    .auto.on { background: #e6b34d; color: #1a1408; }
    .row { display: flex; gap: 6px; margin-top: 8px; }
    .go { flex: 1; height: 36px; border: 0; border-radius: 10px; font-weight: 800; cursor: pointer; }
    .go.buy { background: #1b8f4e; color: #f3fff7; }
    .go.sell { background: #e24b3b; color: #fff6f4; }
    .go.hot { outline: 2px solid #e6b34d; outline-offset: 1px; }
    .pop { position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
      background: rgba(6,10,18,.55); }
    .pop.on { display: flex; }
    .popbox { width: min(320px, calc(100vw - 32px)); border-radius: 20px; padding: 22px 18px 16px;
      background: #141c2b; border: 2px solid #2a354c; text-align: center; }
    .popbox.buy { border-color: #1b8f4e; } .popbox.sell { border-color: #e24b3b; }
    .popword { font-weight: 900; font-size: 56px; }
    .popx { margin-top: 12px; width: 100%; height: 40px; border: 0; border-radius: 10px;
      background: #243044; color: #e8edf7; font-weight: 800; cursor: pointer; }
    .hide { display: none; }
    @media (max-width: 800px) {
      .card { top: auto; bottom: 72px; left: 8px; right: 8px; width: auto; }
      .go { height: 48px; font-size: 16px; }
    }
  `;
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <div class="head" data-grip="1">
      <span class="name">Aurea</span>
      <span class="tag" data-mode>—</span>
    </div>
    <div class="body">
      <div class="side wait" data-side>Watching</div>
      <div class="meta" data-meta>Waiting for the live price</div>
      <div class="row">
        <button class="go buy" type="button" data-trade="buy">BUY</button>
        <button class="go sell" type="button" data-trade="sell">SELL</button>
      </div>
      <div class="note" data-status>Auto off until you turn it on. Live clicks are real orders.</div>
      <button class="auto" type="button" data-auto>Auto off</button>
    </div>
  `;
  const pop = document.createElement("div");
  pop.className = "pop";
  pop.innerHTML = `
    <div class="popbox" data-popbox>
      <div class="popword" data-popword>WAIT</div>
      <div class="meta" data-popnote>Alert. No click.</div>
      <button class="popx" type="button" data-popclose>Close</button>
    </div>`;
  shadow.append(style, card, pop);
  (document.documentElement || document.body).appendChild(host);

  const ticks = [];
  let lastPrice = null;
  let lastAlert = 0;
  let side = null;
  let auto = false;
  try {
    auto = localStorage.getItem("aurea-auto") === "1";
  } catch (err) {
    auto = false;
  }
  const scores = new WeakMap();

  function readMode() {
    const blob = (document.body?.innerText || "").slice(0, 4000);
    return /\bdemo\b/i.test(blob) ? "demo" : "live";
  }

  function priceNodes() {
    const found = [];
    const nodes = document.querySelectorAll("span,div,b,strong,p");
    for (const el of nodes) {
      if (el.children.length) continue;
      const text = el.textContent.trim().replace(/,/g, "");
      if (!PRICE.test(text)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      found.push({ el, value: Number(text), places: (text.split(".")[1] || "").length, area: rect.width * rect.height });
    }
    return found;
  }

  function pickPrice() {
    const nodes = priceNodes().filter((node) => node.places >= 4);
    if (!nodes.length) return null;
    for (const node of nodes) {
      const prev = scores.get(node.el);
      if (prev != null && prev !== node.value) {
        scores.set(node.el, node.value);
        return node.value;
      }
      scores.set(node.el, node.value);
    }
    const groups = new Map();
    for (const node of nodes) {
      const key = Math.round(node.el.getBoundingClientRect().right / 10);
      const list = groups.get(key) || [];
      list.push(node);
      groups.set(key, list);
    }
    let best = null;
    let bestSize = Infinity;
    for (const list of groups.values()) {
      if (list.length < bestSize) {
        bestSize = list.length;
        best = list[0];
      }
    }
    return best ? best.value : nodes[0].value;
  }

  function nextSide(price) {
    if (lastPrice != null && price !== lastPrice) {
      ticks.push(price > lastPrice ? 1 : 0);
      if (ticks.length > 8) ticks.shift();
    }
    lastPrice = price;
    if (ticks.length < 8) return null;
    const ups = ticks.reduce((sum, bit) => sum + bit, 0);
    if (ups >= 5) return "buy";
    if (ups <= 2) return "sell";
    return null;
  }

  let popTimer = 0;
  function showPopup(kind, note) {
    const box = pop.querySelector("[data-popbox]");
    const word = pop.querySelector("[data-popword]");
    box.className = "popbox " + (kind === "buy" ? "buy" : "sell");
    word.className = "popword " + (kind === "buy" ? "buy" : "sell");
    word.textContent = kind === "buy" ? "BUY" : "SELL";
    pop.querySelector("[data-popnote]").textContent = note;
    pop.classList.add("on");
    clearTimeout(popTimer);
    popTimer = setTimeout(() => pop.classList.remove("on"), 12000);
  }
  pop.querySelector("[data-popclose]").addEventListener("click", () => pop.classList.remove("on"));
  pop.addEventListener("click", (event) => {
    if (event.target === pop) pop.classList.remove("on");
  });

  function paint(price) {
    const mode = readMode();
    const idea = price == null ? null : nextSide(price);
    const now = Date.now();
    if (idea && idea !== side && now - lastAlert > 8000) {
      side = idea;
      lastAlert = now;
      showPopup(side, "Alert. No click until you press BUY or SELL.");
      if (auto) send(side);
    }
    if (!idea && ticks.length >= 8 && now - lastAlert > 8000) side = null;
    card.querySelector("[data-mode]").textContent = mode === "demo" ? "Demo" : "Live";
    const sideEl = card.querySelector("[data-side]");
    const meta = card.querySelector("[data-meta]");
    sideEl.className = "side " + (side === "buy" ? "buy" : side === "sell" ? "sell" : "wait");
    sideEl.textContent = side === "buy" ? "BUY hint" : side === "sell" ? "SELL hint" : "Watching";
    meta.textContent = price == null ? "Waiting for the live price" : `${price} · 3s 5s 10s`;
    card.querySelector("[data-trade=buy]").classList.toggle("hot", side === "buy");
    card.querySelector("[data-trade=sell]").classList.toggle("hot", side === "sell");
  }

  function brokerButton(kind) {
    let best = null;
    let area = 0;
    for (const el of document.querySelectorAll("button, a, [role='button']")) {
      if (toneOf(el) !== kind) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 48 || rect.height < 28 || rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const size = rect.width * rect.height;
      if (size > area) {
        area = size;
        best = el;
      }
    }
    return best;
  }

  function toneOf(el) {
    const text = (el.innerText || "").replace(/\s+/g, " ").trim().toUpperCase();
    if (text.length > 0 && text.length <= 20) {
      if (/\b(BUY|HIGHER|CALL|UP)\b/.test(text)) return "buy";
      if (/\b(SELL|LOWER|PUT|DOWN)\b/.test(text)) return "sell";
    }
    const match = getComputedStyle(el).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return null;
    const red = Number(match[1]);
    const green = Number(match[2]);
    const blue = Number(match[3]);
    if (green > 90 && green > red + 25 && green > blue) return "buy";
    if (red > 90 && red > green + 25 && red > blue) return "sell";
    return null;
  }

  function send(kind) {
    const status = card.querySelector("[data-status]");
    const target = brokerButton(kind);
    if (!target) {
      status.textContent = kind === "buy" ? "Walang green BUY sa screen." : "Walang red SELL sa screen.";
      return;
    }
    target.click();
    status.textContent = kind === "buy" ? "Auto click · green BUY" : "Auto click · red SELL";
  }

  function paintAuto() {
    const button = card.querySelector("[data-auto]");
    button.textContent = auto ? "Auto on" : "Auto off";
    button.classList.toggle("on", auto);
  }

  paintAuto();
  card.querySelector("[data-auto]").addEventListener("click", () => {
    auto = !auto;
    try {
      localStorage.setItem("aurea-auto", auto ? "1" : "0");
    } catch (err) {
      /* ignore private mode */
    }
    paintAuto();
    card.querySelector("[data-status]").textContent = auto
      ? "Auto on. Live clicks are real orders. Signal is not proven there."
      : "Auto off until you turn it on.";
    if (auto && side) {
      lastAlert = Date.now();
      send(side);
    }
  });

  card.querySelectorAll("[data-trade]").forEach((button) => {
    button.addEventListener("click", () => send(button.getAttribute("data-trade")));
  });

  let drag = null;
  card.querySelector("[data-grip]").addEventListener("pointerdown", (event) => {
    const grip = event.currentTarget;
    grip.setPointerCapture(event.pointerId);
    const rect = card.getBoundingClientRect();
    drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
  });
  card.querySelector("[data-grip]").addEventListener("pointermove", (event) => {
    if (!drag) return;
    const maxX = Math.max(8, window.innerWidth - card.offsetWidth - 8);
    const maxY = Math.max(8, window.innerHeight - card.offsetHeight - 8);
    card.style.left = `${Math.max(8, Math.min(maxX, event.clientX - drag.dx))}px`;
    card.style.top = `${Math.max(8, Math.min(maxY, event.clientY - drag.dy))}px`;
    card.style.right = "auto";
  });
  card.querySelector("[data-grip]").addEventListener("pointerup", () => {
    drag = null;
  });

  window.__aureaFloatPaint = paint;
  setInterval(() => paint(pickPrice()), 400);
})();
