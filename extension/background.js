chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

chrome.action.onClicked.addListener(() => {
  chrome.sidePanel.setOptions({ enabled: true }).catch(() => {});
});

function press(tabId, x, y, done) {
  const target = { tabId };
  chrome.debugger.attach(target, "1.3", () => {
    if (chrome.runtime.lastError) {
      done(false);
      return;
    }
    chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
      type: "mousePressed", x, y, button: "left", clickCount: 1
    }, () => {
      chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
        type: "mouseReleased", x, y, button: "left", clickCount: 1
      }, () => {
        chrome.debugger.detach(target, () => done(true));
      });
    });
  });
}

function readAnswer(text) {
  const source = String(text || "");
  const wrapped = source.match(/"side"\s*:\s*"(buy|sell|wait)"/i);
  if (wrapped) {
    const reason = source.match(/"reason"\s*:\s*"([^"]*)"/);
    return { side: wrapped[1].toLowerCase(), reason: reason ? reason[1] : "" };
  }
  try {
    const parsed = JSON.parse(source);
    const side = parsed && (parsed.side === "buy" || parsed.side === "sell" || parsed.side === "wait") ? parsed.side : "";
    if (side) return { side, reason: String(parsed.reason || "") };
  } catch (err) { /* not a full JSON document */ }
  const bare = source.trim().toLowerCase();
  if (bare === "buy" || bare === "sell" || bare === "wait") return { side: bare, reason: "" };
  return null;
}

function askModel(key, model, user, done, started) {
  fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 80,
      stream: true,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Reply JSON only: {\"side\":\"buy\"|\"sell\"|\"wait\",\"reason\":\"4 words\"}." },
        { role: "user", content: user }
      ]
    })
  }).then(async (res) => {
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const message = data && data.error && (data.error.message || data.error.code);
      const retryMs = rateLimit(message);
      done({ error: retryMs ? "Rate limit. Paused." : (message || "Groq rejected the key."), retryMs });
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let raw = "";
    let content = "";
    const finish = (side, reason) => {
      reader.cancel().catch(() => {});
      done({ side, reason: String(reason || "").slice(0, 90), ms: Date.now() - started });
    };
    while (true) {
      const step = await reader.read();
      if (step.done) break;
      raw += decoder.decode(step.value, { stream: true });
      const lines = raw.split("\n");
      raw = lines.pop();
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const json = JSON.parse(data);
          const delta = json.choices && json.choices[0] && json.choices[0].delta;
          const piece = delta && (delta.content || delta.reasoning || "");
          if (piece) content += piece;
        } catch (err) { /* wait for the next chunk */ }
      }
      const sideMatch = content.match(/"side"\s*:\s*"(buy|sell|wait)"/);
      if (sideMatch) {
        const reasonMatch = content.match(/"reason"\s*:\s*"([^"]*)"/);
        finish(sideMatch[1], reasonMatch ? reasonMatch[1] : "");
        return;
      }
    }
    const parsed = readAnswer(content);
    if (!parsed) {
      done({ error: "Groq reply was not JSON." });
      return;
    }
    const side = parsed.side === "buy" || parsed.side === "sell" ? parsed.side : "wait";
    done({ side, reason: String(parsed.reason || "").slice(0, 90), ms: Date.now() - started });
  }).catch(() => done({ error: "Groq request failed." }));
}

function rateLimit(message) {
  const text = String(message || "");
  if (!/rate limit/i.test(text)) return 0;
  const wait = text.match(/(\d+)\s*m\w*\s*(\d+)\s*s/i);
  if (wait) return (Number(wait[1]) * 60 + Number(wait[2])) * 1000;
  return 15 * 60 * 1000;
}

function askGroq(payload, done) {
  chrome.storage.local.get({ groqKey: "" }, ({ groqKey }) => {
    const key = String(groqKey || "").trim();
    if (!key) {
      done({ error: "Add your Groq API key in the extension options." });
      return;
    }
    const prices = Array.isArray(payload.prices) ? payload.prices.slice(-12) : [];
    const user = "pair " + (payload.pair || "") + " sec " + (payload.seconds || "") + " prices " + prices.join(",");
    const started = Date.now();
    askModel(key, "qwen/qwen3.8-27b", user, (result) => {
      if (result && result.retryMs) {
        done(result);
        return;
      }
      if (result && result.error && /not found|does not exist|decommissioned|unknown model/i.test(result.error)) {
        askModel(key, "openai/gpt-oss-20b", user, done, started);
        return;
      }
      done(result);
    }, started);
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !sender.tab) return;
  if (msg.type === "aurea-press") {
    press(sender.tab.id, msg.x, msg.y, (ok) => sendResponse({ ok }));
    return true;
  }
  if (msg.type === "aurea-ask") {
    askGroq(msg.payload || {}, sendResponse);
    return true;
  }
});
