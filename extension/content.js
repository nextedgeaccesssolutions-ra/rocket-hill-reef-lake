(() => {
  if (window.__aureaFloat) return;
  window.__aureaFloat = true;
  window.__aureaHook = true;

  const emit = (text) => {
    let parsed;
    try { parsed = JSON.parse(text); } catch (err) { return; }
    if (!Array.isArray(parsed)) return;
    for (const row of parsed) {
      if (!Array.isArray(row) || row.length < 3 || typeof row[2] !== "number") continue;
      window.postMessage({ source: "aurea-tick", symbol: String(row[0]), price: row[2] }, "*");
    }
  };
  const take = (data) => {
    if (typeof data === "string") emit(data);
    else if (data instanceof ArrayBuffer) emit(new TextDecoder().decode(data));
    else if (typeof Blob !== "undefined" && data instanceof Blob) data.text().then(emit).catch(() => {});
  };
  const NativeWS = window.WebSocket;
  function PatchedWS(url, protocols) {
    const ws = protocols === undefined ? new NativeWS(url) : new NativeWS(url, protocols);
    ws.addEventListener("message", (event) => take(event.data));
    return ws;
  }
  PatchedWS.prototype = NativeWS.prototype;
  PatchedWS.CONNECTING = NativeWS.CONNECTING;
  PatchedWS.OPEN = NativeWS.OPEN;
  PatchedWS.CLOSING = NativeWS.CLOSING;
  PatchedWS.CLOSED = NativeWS.CLOSED;
  window.WebSocket = PatchedWS;

  const host = document.createElement("div");
  host.id = "aurea-float-host";
  host.style.cssText = "all:initial;position:fixed;z-index:2147483646;top:0;left:0;";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    .card { position: fixed; top: 64px; right: 12px; width: 248px; border-radius: 18px;
      background: #141c2b; color: #e8edf7; font: 13px/1.35 system-ui, sans-serif;
      box-shadow: 0 16px 40px rgba(0,0,0,.5); border: 1px solid #2a354c; user-select: none; }
    .card.buy { border-color: #1b8f4e; } .card.sell { border-color: #e24b3b; }
    .head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; cursor: grab; touch-action: none; }
    .name { font-weight: 800; } .ver { color: #8b97ad; font-size: 10px; }
    .tag { margin-left: auto; color: #e6b34d; font-size: 11px; font-weight: 700; }
    .body { padding: 0 10px 10px; }
    .side { font-weight: 900; font-size: 32px; letter-spacing: .04em; }
    .buy { color: #3dce7a; } .sell { color: #ff7a59; } .wait { color: #8b97ad; font-size: 18px; }
    .meta, .note { margin-top: 4px; color: #8b97ad; font-size: 11px; }
    .auto { width: 100%; height: 34px; margin-top: 8px; border: 0; border-radius: 10px;
      background: #243044; color: #e8edf7; font-weight: 800; cursor: pointer; }
    .auto.on { background: #e6b34d; color: #1a1408; }
    .check { width: 100%; height: 32px; margin-top: 6px; border: 0; border-radius: 10px;
      background: transparent; color: #e6b34d; font-weight: 800; cursor: pointer; }
    .warn { margin-top: 8px; color: #e6b34d; font-size: 11px; }
    .warn.live { color: #ffb4a8; }
    .row { display: flex; gap: 6px; margin-top: 8px; }
    .go { flex: 1; height: 42px; border: 0; border-radius: 10px; font-weight: 800; cursor: pointer; }
    .go.buy { background: #1b8f4e; color: #f3fff7; } .go.sell { background: #e24b3b; color: #fff6f4; }
    .go.hot { outline: 2px solid #e6b34d; outline-offset: 1px; }
    .arrow { display: none; width: 22px; align-self: center; color: #ff3b30; font-size: 26px; font-weight: 900;
      line-height: 1; pointer-events: none; text-shadow: 0 2px 6px rgba(0,0,0,.7); }
    .arrow.on { display: block; }
    .arrow.buy.on { animation: aim-right .8s ease-in-out infinite; }
    .arrow.sell.on { animation: aim-left .8s ease-in-out infinite; }
    .aim { display: none; position: fixed; z-index: 2147483646; width: 36px; height: 36px; align-items: center;
      justify-content: center; color: #ff3b30; font-size: 32px; font-weight: 900; line-height: 1;
      pointer-events: none; text-shadow: 0 2px 8px rgba(0,0,0,.85); }
    .aim.on { display: flex; animation: aim-right .8s ease-in-out infinite; }
    @keyframes aim-right { 50% { transform: translateX(7px); } }
    @keyframes aim-left { 50% { transform: translateX(-7px); } }
    .pop { position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
      background: rgba(6,10,18,.55); }
    .pop.on { display: flex; }
    .popbox { width: min(320px, calc(100vw - 32px)); border-radius: 20px; padding: 22px 18px 16px;
      background: #141c2b; border: 2px solid #2a354c; text-align: center;
      box-shadow: 0 24px 60px rgba(0,0,0,.55); }
    .popbox.buy { border-color: #1b8f4e; } .popbox.sell { border-color: #e24b3b; }
    .popword { font-weight: 900; font-size: 56px; letter-spacing: .04em; }
    .popx { margin-top: 12px; width: 100%; height: 40px; border: 0; border-radius: 10px;
      background: #243044; color: #e8edf7; font-weight: 800; cursor: pointer; }
    .lanes { position: fixed; left: 12px; right: 270px; top: 118px; bottom: 168px; pointer-events: none; }
    .lane { position: absolute; left: 0; right: 0; display: flex; align-items: center; gap: 8px;
      opacity: .45; transform: translateY(-50%); }
    .lane i { flex: 1; height: 0; border-top: 2px solid currentColor; }
    .lane.wait i { border-top-style: dashed; }
    .lane span { font: 700 12px/1 system-ui, sans-serif; letter-spacing: .08em; }
    .lane.sell { color: #ff7a59; } .lane.wait { color: #e6b34d; } .lane.buy { color: #3dce7a; }
    .lane.on { opacity: 1; } .lane.on i { border-top-width: 3px; }
    @media (max-width: 800px) {
      .card { top: auto; bottom: 78px; left: 8px; right: 8px; width: auto; }
      .go { height: 48px; font-size: 16px; }
      .lanes { left: 8px; right: 8px; top: 108px; bottom: 220px; }
    }
  `;
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <div class="head" data-grip="1"><span class="name">Aurea</span><span class="ver">1.25.0</span><span class="tag" data-mode>—</span></div>
    <div class="body">
      <div class="side wait" data-side>WATCH</div>
      <div class="meta" data-meta>Waiting for the pair price</div>
      <div class="row">
        <span class="arrow buy" data-arrow="buy">➡</span>
        <button class="go buy" type="button" data-trade="buy">BUY</button>
        <button class="go sell" type="button" data-trade="sell">SELL</button>
        <span class="arrow sell" data-arrow="sell">⬅</span>
      </div>
      <div class="note" data-status>Wait for BUY or SELL. Auto trade is off.</div>
      <button class="auto" type="button" data-auto>Auto off</button>
      <button class="check" type="button" data-check>Check setup</button>
      <div class="warn" data-warn>Demo clicks are practice money. A live click is a real order.</div>
    </div>`;
  const pop = document.createElement("div");
  pop.className = "pop";
  pop.setAttribute("data-pop", "1");
  pop.innerHTML = `
    <div class="popbox" data-popbox>
      <div class="popword wait" data-popword>WAIT</div>
      <div class="meta" data-popnote>Alert. Auto trade is off.</div>
      <button class="popx" type="button" data-popclose>Close</button>
    </div>`;
  shadow.append(style, card, pop);
  const aim = document.createElement("div");
  aim.className = "aim";
  aim.setAttribute("data-aim", "1");
  aim.textContent = "➡";
  shadow.append(aim);
  const lanes = document.createElement("div");
  lanes.className = "lanes";
  lanes.innerHTML = `
    <div class="lane sell" data-lane="sell" style="top:36%"><span>SELL</span><i></i></div>
    <div class="lane wait on" data-lane="wait" style="top:50%"><span>WAIT</span><i></i></div>
    <div class="lane buy" data-lane="buy" style="top:64%"><span>BUY</span><i></i></div>`;
  shadow.append(lanes);
  const mount = () => {
    if (!host.isConnected) (document.documentElement || document.body).appendChild(host);
  };
  mount();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });

  const series = new Map();
  let lastAlert = 0;
  let side = null;
  let auto = false;
  let statusUntil = 0;
  function accountLabel() {
    const block = document.querySelector(".balance-info-block");
    return ((block && block.innerText) || "").replace(/\s+/g, " ").trim();
  }
  function demoAccount() {
    const label = accountLabel();
    if (label) {
      if (/gold|real/i.test(label) && !/demo/i.test(label)) return false;
      if (/demo/i.test(label)) return true;
    }
    return /\/demo/i.test(location.href);
  }
  try {
    auto = localStorage.getItem("aurea-auto-20") === "1";
  } catch (err) {
    auto = false;
  }
  function setStatus(text, holdMs) {
    card.querySelector("[data-status]").textContent = text;
    statusUntil = Date.now() + (holdMs || 0);
  }
  function pairSymbol() {
    const label = ((document.querySelector(".pair") || {}).innerText || "").replace(/\s+/g, " ").trim();
    const otc = /OTC/i.test(label);
    const core = label.replace(/OTC/gi, "").replace(/[^A-Za-z]/g, "").toUpperCase();
    if (core.length < 6) return null;
    return otc ? core + "_otc" : core;
  }
  function tradable() {
    const inactive = document.querySelector(".asset-inactive");
    if (!inactive) return true;
    const style = getComputedStyle(inactive);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.05) return true;
    const rect = inactive.getBoundingClientRect();
    return rect.width < 20 || rect.height < 20;
  }
  function stakeAmount() {
    const nodes = document.querySelectorAll("input, [contenteditable='true']");
    for (const el of nodes) {
      const hint = [
        el.className, el.id, el.getAttribute("name"), el.getAttribute("placeholder"),
        el.getAttribute("aria-label"), el.closest("div") && el.closest("div").className
      ].join(" ").toLowerCase();
      if (!/amount|sum|bet|invest|deal/.test(hint)) continue;
      const raw = String(el.value || el.textContent || "").replace(/[^0-9.]/g, "");
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  }
  function stakeTooBig() {
    const n = stakeAmount();
    return n != null && n >= 100;
  }
  function boll(values) {
    if (values.length < 20) return null;
    const slice = values.slice(-20);
    const mid = slice.reduce((sum, value) => sum + value, 0) / slice.length;
    let variance = 0;
    for (const value of slice) variance += (value - mid) * (value - mid);
    const sd = Math.sqrt(variance / slice.length);
    if (!(sd > 0)) return null;
    return { upper: mid + 2 * sd, lower: mid - 2 * sd };
  }
  function biasFor(values) {
    const band = boll(values);
    if (!band) return null;
    const last = values[values.length - 1];
    const mid = (band.upper + band.lower) / 2;
    if (last === mid) return null;
    return last < mid ? "buy" : "sell";
  }
  function ideaFor(values) {
    const band = boll(values);
    if (!band) return null;
    const prev = values[values.length - 2];
    const last = values[values.length - 1];
    if (last <= band.lower && last > prev) return "buy";
    if (last >= band.upper && last < prev) return "sell";
    return null;
  }
  function toneOf(el) {
    const text = (el.innerText || "").replace(/\s+/g, " ").trim().toUpperCase();
    if (text && text.length <= 28) {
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
  function brokerButton(kind) {
    let best = null;
    let area = 0;
    for (const el of document.querySelectorAll("button, a, [role='button']")) {
      if (host.contains(el) || toneOf(el) !== kind) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 48 || rect.height < 28 || rect.bottom < 0 || rect.top > innerHeight) continue;
      const size = rect.width * rect.height;
      if (size > area) {
        area = size;
        best = el;
      }
    }
    return best;
  }
  function payoutPercent() {
    const nodes = document.querySelectorAll("button, a, span");
    for (const el of nodes) {
      const text = (el.innerText || "").trim();
      if (text.length > 24) continue;
      const plus = text.indexOf("+");
      const pct = text.indexOf("%", plus + 1);
      if (plus < 0 || pct !== plus + 3) continue;
      const n = Number(text.slice(plus + 1, pct));
      if (n >= 30 && n <= 100) return n;
    }
    return null;
  }
  function alertWord() {
    return side === "buy" ? "BUY" : side === "sell" ? "SELL" : "WAIT";
  }
  function send(kind) {
    const word = kind === "buy" ? "BUY" : "SELL";
    if (!tradable()) {
      setStatus("Alert: " + word + ". Pair is closed. No click.", 4000);
      return false;
    }
    const target = brokerButton(kind);
    if (!target) {
      setStatus(kind === "buy" ? "BUY alert. Green button not on screen." : "SELL alert. Red button not on screen.", 4000);
      return false;
    }
    const rect = target.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);
    const where = demoAccount() ? "demo" : "live";
    const desktop = document.documentElement.getAttribute("data-aurea-desktop") === "1";
    document.documentElement.setAttribute("data-aurea-shot", (groqStamp || Date.now()) + "," + kind + "," + x + "," + y);
    if (desktop) {
      document.documentElement.setAttribute("data-aurea-press-result", "need");
      setStatus("Arrow " + word + " handed to Desktop Commander on " + where + ".", 8000);
      return true;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      document.removeEventListener("aurea-press-result", finish);
      const result = document.documentElement.getAttribute("data-aurea-press-result");
      if (result !== "ok") {
        if (desktop) document.documentElement.setAttribute("data-aurea-press-result", "need");
        else target.click();
      }
      setStatus(desktop ? "Arrow " + word + " handed to Desktop Commander on " + where + "." : "Arrow clicked " + word + " on " + where + ".", 8000);
    };
    document.addEventListener("aurea-press-result", finish);
    document.documentElement.setAttribute("data-aurea-press", x + "," + y);
    document.documentElement.setAttribute("data-aurea-press-result", "");
    document.dispatchEvent(new Event("aurea-press"));
    setTimeout(finish, 1200);
    return true;
  }
  function idleStatus() {
    const word = "Alert: " + alertWord() + ".";
    const pay = payoutPercent();
    const payText = pay == null ? "" : " Payout " + pay + "%.";
    if (!tradable()) return word + " Pair is closed. No click." + payText;
    const where = demoAccount() ? "demo" : "live";
    if (!auto) return word + " Auto trade is off. Click BUY or SELL, or turn Auto on." + payText;
    return word + " Auto trade is on. Desktop Commander clicks the " + where + " button. The Groq key stays in this extension." + payText;
  }
  function tradeSeconds() {
    const block = document.querySelector(".block--expiration-inputs");
    const text = ((block && block.innerText) || "").replace(/\s+/g, " ");
    const match = text.match(/(\d{1,2}):(\d{2}):(\d{2})/);
    if (!match) return null;
    const sec = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    return sec > 0 ? sec : null;
  }
  function placeLanes() {
    const sec = tradeSeconds();
    const used = sec || 5;
    const span = Math.max(0, Math.min(1, (used - 3) / 57));
    const gap = 14 + span * 32;
    lanes.querySelector("[data-lane=sell]").style.top = (50 - gap) + "%";
    lanes.querySelector("[data-lane=wait]").style.top = "50%";
    lanes.querySelector("[data-lane=buy]").style.top = (50 + gap) + "%";
    lanes.querySelector("[data-lane=wait] span").textContent = sec ? "WAIT " + sec + "s" : "WAIT";
  }
  function paint() {
    const symbol = pairSymbol();
    const values = symbol ? series.get(symbol) || [] : [];
    const price = values.length ? values[values.length - 1] : null;
    const now = Date.now();
    const shown = groqSide === "buy" || groqSide === "sell" ? groqSide : null;
    card.className = "card" + (shown === "buy" ? " buy" : shown === "sell" ? " sell" : "");
    card.querySelector("[data-mode]").textContent = demoAccount() ? "DEMO" : "LIVE";
    const warn = card.querySelector("[data-warn]");
    const liveAccount = !demoAccount();
    warn.classList.toggle("live", liveAccount);
    warn.textContent = liveAccount
      ? "Live account. The arrow places a real order. You can lose the stake."
      : "Demo account. Practice money only. A live arrow click is a real order.";
    const sideEl = card.querySelector("[data-side]");
    sideEl.className = "side " + (shown === "buy" ? "buy" : shown === "sell" ? "sell" : "wait");
    sideEl.textContent = shown === "buy" ? "BUY" : shown === "sell" ? "SELL" : "WAIT";
    const name = symbol ? symbol.replace("_otc", " OTC") : "pair";
    const live = Date.now() - lastTickAt < 3000;
    card.querySelector("[data-meta]").textContent = price == null ? "Waiting for the WebSocket" : name + " · " + price + (live ? " · live" : "");
    card.querySelector("[data-trade=buy]").classList.toggle("hot", groqSide === "buy");
    card.querySelector("[data-trade=sell]").classList.toggle("hot", groqSide === "sell");
    card.querySelector("[data-arrow=buy]").classList.toggle("on", groqSide === "buy");
    card.querySelector("[data-arrow=sell]").classList.toggle("on", groqSide === "sell");
    placeAim();
    const mark = shown === "buy" ? "buy" : shown === "sell" ? "sell" : "wait";
    lanes.querySelectorAll("[data-lane]").forEach((el) => {
      el.classList.toggle("on", el.getAttribute("data-lane") === mark);
    });
    placeLanes();
    if (now >= statusUntil) setStatus(price == null ? "Waiting for the pair price." : idleStatus());
  }
  let lastTickAt = 0;
  function onLiveTick(symbol, price) {
    const list = series.get(symbol) || [];
    if (list[list.length - 1] === price) return;
    list.push(price);
    if (list.length > 40) list.shift();
    series.set(symbol, list);
    lastTickAt = Date.now();
    if (symbol !== pairSymbol()) return;
    const idea = ideaFor(list);
    const now = Date.now();
    if (!idea || now - lastAlert <= 12000) return;
    lastAlert = now;
    if (auto) setStatus("Watching the price. The arrow will click when it appears.", 4000);
    else {
      setStatus("Alert: " + (idea === "buy" ? "BUY" : "SELL") + ". Auto trade is off. No click.", 8000);
      showPopup(idea, "Auto trade is off. No click.");
    }
    paint();
  }
  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.source !== "aurea-tick") return;
    onLiveTick(event.data.symbol, event.data.price);
  });

  let popTimer = 0;
  function showPopup(kind, note) {
    const box = pop.querySelector("[data-popbox]");
    const word = pop.querySelector("[data-popword]");
    box.className = "popbox" + (kind === "buy" ? " buy" : kind === "sell" ? " sell" : "");
    word.className = "popword " + (kind === "buy" ? "buy" : kind === "sell" ? "sell" : "wait");
    word.textContent = kind === "buy" ? "BUY" : kind === "sell" ? "SELL" : "WAIT";
    pop.querySelector("[data-popnote]").textContent = note;
    pop.classList.add("on");
    clearTimeout(popTimer);
    popTimer = setTimeout(() => pop.classList.remove("on"), 12000);
  }
  pop.querySelector("[data-popclose]").addEventListener("click", () => pop.classList.remove("on"));
  pop.addEventListener("click", (event) => {
    if (event.target === pop) pop.classList.remove("on");
  });
  function localArrow() {
    const symbol = pairSymbol();
    const values = symbol ? (series.get(symbol) || []) : [];
    const idea = ideaFor(values);
    const mins = groqUntil > Date.now() ? Math.max(1, Math.ceil((groqUntil - Date.now()) / 60000)) : 0;
    const why = mins ? "Groq backoff " + mins + " min" + (groqFails ? " (try " + groqFails + ")" : "") + "." : "Groq budget saved.";
    if (idea !== "buy" && idea !== "sell") {
      if (groqSide) groqSide = null;
      setStatus(why + " No arrow yet.", 4000);
      paint();
      return;
    }
    if (groqSide === idea) return;
    groqSide = idea;
    groqStamp = Date.now();
    side = idea;
    const risk = demoAccount() ? "Demo practice click." : "LIVE real order. You can lose the stake.";
    showPopup(idea, risk + " Local arrow " + idea.toUpperCase() + ".");
    setStatus(why + " Local arrow " + idea.toUpperCase() + ".", 8000);
    paint();
  }
  function askGroq() {
    if (!auto || groqBusy) return;
    const symbol = pairSymbol();
    const values = symbol ? (series.get(symbol) || []) : [];
    if (values.length < 8) {
      setStatus("Auto trade on. Waiting for prices before Groq.", 2000);
      return;
    }
    const now = Date.now();
    const budget = groqBudget();
    if (now < groqUntil || budget.used >= 90) {
      localArrow();
      return;
    }
    const idea = ideaFor(values);
    if (idea !== "buy" && idea !== "sell") return;
    if (!groqFails && idea === lastGroqIdea && now - lastGroq < 900000) return;
    if (!groqFails && now - lastGroq < 300000) return;
    lastGroqIdea = idea;
    markGroqCall();
    groqBusy = true;
    lastGroq = now;
    const payload = {
      pair: symbol,
      prices: values.slice(-12),
      payout: payoutPercent(),
      seconds: tradeSeconds()
    };
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      groqBusy = false;
      document.removeEventListener("aurea-answer", finish);
      let answer = {};
      try { answer = JSON.parse(document.documentElement.getAttribute("data-aurea-answer") || "{}"); } catch (err) { answer = {}; }
      if (!auto) return;
      if (!answer.side && !answer.error) answer.error = "No reply.";
      if (answer.retryMs || answer.error) {
        const wait = Math.max(Number(answer.retryMs) || 0, nextBackoff());
        groqUntil = Date.now() + wait;
        try { localStorage.setItem("aurea-groq-until", String(groqUntil)); } catch (err) { /* private */ }
        localArrow();
        return;
      }
      clearBackoff();
      if (answer.side !== "buy" && answer.side !== "sell") {
        side = null;
        groqSide = null;
        setStatus("Groq: WAIT. " + (answer.reason || "No click.") + (answer.ms ? " " + answer.ms + "ms." : ""), 8000);
        paint();
        return;
      }
      side = answer.side;
      groqSide = answer.side;
      groqStamp = Date.now();
      lastAlert = Date.now();
      const risk = demoAccount() ? "Demo practice click." : "LIVE real order. You can lose the stake.";
      showPopup(side, risk + " Arrow will click " + (side === "buy" ? "BUY" : "SELL") + ". " + (answer.reason || ""));
      setStatus("Groq: " + (side === "buy" ? "BUY" : "SELL") + ". " + (answer.reason || "") + (answer.ms ? " " + answer.ms + "ms." : ""), 4000);
      paint();
    };
    document.addEventListener("aurea-answer", finish);
    document.documentElement.setAttribute("data-aurea-ask", JSON.stringify(payload));
    document.documentElement.setAttribute("data-aurea-answer", "");
    document.dispatchEvent(new Event("aurea-ask"));
    setTimeout(finish, 8000);
  }
  window.__aureaPopup = showPopup;
  function verifySetup() {
    const where = demoAccount() ? "DEMO" : "LIVE";
    const buy = brokerButton("buy");
    const sell = brokerButton("sell");
    const mark = (el) => {
      if (!el) return;
      const prev = el.style.outline;
      const prevOff = el.style.outlineOffset;
      el.style.outline = "3px solid #e6b34d";
      el.style.outlineOffset = "2px";
      setTimeout(() => {
        el.style.outline = prev;
        el.style.outlineOffset = prevOff;
      }, 5000);
    };
    mark(buy);
    mark(sell);
    const stake = stakeAmount();
    const sec = tradeSeconds();
    const open = tradable();
    const ok = open && buy && sell;
    const text = (ok ? "Check passed. " : "Check failed. ")
      + where
      + (auto ? ", auto ON" : ", auto off")
      + (open ? ", pair open" : ", pair closed")
      + (buy ? ", BUY found" : ", BUY missing")
      + (sell ? ", SELL found" : ", SELL missing")
      + (stake != null ? ", stake " + stake : "")
      + (sec ? ", " + sec + "s" : "")
      + ". No order placed.";
    setStatus(text, 12000);
    return text;
  }
  let groqBusy = false;
  let lastGroq = 0;
  let lastGroqIdea = null;
  function groqBudget() {
    const day = new Date().toISOString().slice(0, 10);
    try {
      const saved = JSON.parse(localStorage.getItem("aurea-groq-budget") || "{}");
      if (saved.day === day) return { day, used: Number(saved.used) || 0 };
    } catch (err) { /* private */ }
    return { day, used: 0 };
  }
  function markGroqCall() {
    const budget = groqBudget();
    budget.used += 1;
    try { localStorage.setItem("aurea-groq-budget", JSON.stringify(budget)); } catch (err) { /* private */ }
  }
  let groqSide = null;
  let groqStamp = 0;
  let aimStamp = 0;
  let groqUntil = 0;
  let groqFails = 0;
  try { groqUntil = Number(localStorage.getItem("aurea-groq-until")) || 0; } catch (err) { groqUntil = 0; }
  try { groqFails = Number(localStorage.getItem("aurea-groq-fails")) || 0; } catch (err) { groqFails = 0; }
  function nextBackoff() {
    groqFails += 1;
    try { localStorage.setItem("aurea-groq-fails", String(groqFails)); } catch (err) { /* private */ }
    return Math.min(900000, 30000 * Math.pow(2, groqFails - 1));
  }
  function clearBackoff() {
    groqFails = 0;
    try { localStorage.setItem("aurea-groq-fails", "0"); } catch (err) { /* private */ }
  }
  function placeAim() {
    if (groqSide !== "buy" && groqSide !== "sell") {
      aim.classList.remove("on");
      document.documentElement.setAttribute("data-aurea-arrow", "");
      return;
    }
    const target = brokerButton(groqSide);
    if (!target) {
      aim.classList.remove("on");
      document.documentElement.setAttribute("data-aurea-arrow", "");
      return;
    }
    const rect = target.getBoundingClientRect();
    aim.classList.add("on");
    aim.style.top = Math.round(rect.top + rect.height / 2 - 18) + "px";
    aim.style.left = Math.max(8, Math.round(rect.left - 40)) + "px";
    document.documentElement.setAttribute("data-aurea-arrow", groqStamp + "," + groqSide);
    if (auto && aimStamp !== groqStamp) {
      if (send(groqSide)) aimStamp = groqStamp;
    }
  }
  function paintAuto() {
    const button = card.querySelector("[data-auto]");
    button.textContent = auto ? "Auto trade on" : "Auto trade off";
    button.classList.toggle("on", auto);
  }
  paintAuto();
  card.querySelector("[data-auto]").addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    auto = !auto;
    try { localStorage.setItem("aurea-auto-20", auto ? "1" : "0"); } catch (err) { /* private */ }
    paintAuto();
    if (auto) {
      setStatus("Auto trade on. Asking Groq.", 2000);
      lastGroq = 0;
      askGroq();
      return;
    }
    setStatus(idleStatus(), 4000);
  });
  card.querySelector("[data-check]").addEventListener("click", () => verifySetup());
  window.__aureaCheck = verifySetup;
  card.querySelectorAll("[data-trade]").forEach((button) => {
    button.addEventListener("click", () => send(button.getAttribute("data-trade")));
  });
  let drag = null;
  const grip = card.querySelector("[data-grip]");
  grip.addEventListener("pointerdown", (event) => {
    grip.setPointerCapture(event.pointerId);
    const rect = card.getBoundingClientRect();
    drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
  });
  grip.addEventListener("pointermove", (event) => {
    if (!drag) return;
    card.style.left = Math.max(8, Math.min(innerWidth - card.offsetWidth - 8, event.clientX - drag.dx)) + "px";
    card.style.top = Math.max(8, Math.min(innerHeight - card.offsetHeight - 8, event.clientY - drag.dy)) + "px";
    card.style.right = "auto";
  });
  grip.addEventListener("pointerup", () => { drag = null; });
  function keepVisible() {
    const rect = card.getBoundingClientRect();
    const off = rect.width < 40 || rect.right < 40 || rect.left > innerWidth - 40 || rect.bottom < 40 || rect.top > innerHeight - 40;
    if (off) {
      card.style.left = "auto";
      card.style.right = "12px";
      card.style.top = "64px";
    }
  }
  keepVisible();
  setInterval(() => { keepVisible(); paint(); if (auto) askGroq(); }, 400);
})();
