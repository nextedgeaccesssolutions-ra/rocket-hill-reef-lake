const AUREA = "https://rocket-hill-reef-lake.grok.me";
const frame = document.getElementById("desk");
const empty = document.getElementById("empty");

function show(url) {
  const next = url || AUREA;
  empty.hidden = true;
  frame.hidden = false;
  if (frame.src !== next) frame.src = next;
}

chrome.storage.local.get({ appUrl: AUREA }, ({ appUrl }) => show(appUrl || AUREA));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.appUrl) show(changes.appUrl.newValue || AUREA);
});

document.getElementById("options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("pop").addEventListener("click", () => {
  chrome.storage.local.get({ appUrl: AUREA }, ({ appUrl }) => {
    chrome.windows.create({ url: appUrl || AUREA, type: "popup", width: 420, height: 880 });
  });
});
