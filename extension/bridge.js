document.addEventListener("aurea-press", () => {
  const raw = document.documentElement.getAttribute("data-aurea-press") || "";
  const parts = raw.split(",");
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  chrome.runtime.sendMessage({ type: "aurea-press", x, y }, (res) => {
    document.documentElement.setAttribute("data-aurea-press-result", res && res.ok ? "ok" : "fail");
    document.dispatchEvent(new Event("aurea-press-result"));
  });
});

document.addEventListener("aurea-ask", () => {
  let payload = {};
  try { payload = JSON.parse(document.documentElement.getAttribute("data-aurea-ask") || "{}"); } catch (err) { payload = {}; }
  chrome.runtime.sendMessage({ type: "aurea-ask", payload }, (res) => {
    document.documentElement.setAttribute("data-aurea-answer", JSON.stringify(res || { error: "No reply." }));
    document.dispatchEvent(new Event("aurea-answer"));
  });
});
